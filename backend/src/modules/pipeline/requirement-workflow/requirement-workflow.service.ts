import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StateGraph, END, START } from '@langchain/langgraph';
import { v4 as uuid } from 'uuid';

import { RequirementWorkflowState, WorkflowNode, WorkflowStatus } from './entities/workflow-state.entity';
import { HitlReview, HitlDecision, HitlStatus } from '../../workspace/hitl/entities/hitl-review.entity';
import { LangfuseService } from '../../../infrastructure/langfuse/langfuse.service';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';

import { ExtractNode } from './nodes/extract.node';
import { ParseNode } from './nodes/parse.node';
import { ScoreNode } from './nodes/score.node';
import { HitlNode } from './nodes/hitl.node';
import { GenerateNode } from './nodes/generate.node';
import { EvaluateNode } from './nodes/evaluate.node';
import { ExportNode } from './nodes/export.node';

import {
  RequirementState,
  createInitialState,
} from './requirement-state.interface';

export interface StartWorkflowDto {
  jiraTicketId: string;
  tenantId: string;
  projectId: string;
  userId: string;
  userRole: string;
}

@Injectable()
export class RequirementWorkflowService {
  private readonly logger = new Logger(RequirementWorkflowService.name);

  constructor(
    @InjectRepository(RequirementWorkflowState)
    private readonly workflowRepo: Repository<RequirementWorkflowState>,
    @InjectRepository(HitlReview)
    private readonly hitlRepo: Repository<HitlReview>,
    private readonly langfuse: LangfuseService,
    private readonly notificationsService: NotificationsService,
    private readonly extractNode: ExtractNode,
    private readonly parseNode: ParseNode,
    private readonly scoreNode: ScoreNode,
    private readonly hitlNode: HitlNode,
    private readonly generateNode: GenerateNode,
    private readonly evaluateNode: EvaluateNode,
    private readonly exportNode: ExportNode,
  ) {}

  /**
   * Start a new end-to-end workflow for a Jira ticket.
   * Returns the workflow state ID that can be polled for status.
   */
  async startWorkflow(dto: StartWorkflowDto): Promise<{ workflowStateId: string }> {
    const workflowStateId = uuid();

    // Create Langfuse trace for the entire workflow run
    const langfuseTraceId = this.langfuse.trace({
      name: 'requirement_workflow',
      userId: dto.userId,
      sessionId: workflowStateId,
      input: {
        jiraTicketId: dto.jiraTicketId,
        projectId: dto.projectId,
        tenantId: dto.tenantId,
      },
      metadata: {
        tenantId: dto.tenantId,
        jiraTicketId: dto.jiraTicketId,
        projectId: dto.projectId,
      },
    });

    // Persist initial workflow state to DB
    const workflowRecord = this.workflowRepo.create({
      id: workflowStateId,
      tenantId: dto.tenantId,
      jiraTicketId: dto.jiraTicketId,
      currentNode: WorkflowNode.EXTRACT,
      previousNodes: [],
      status: WorkflowStatus.RUNNING,
      workflowState: {},
      langfuseTraceId,
    });
    await this.workflowRepo.save(workflowRecord);

    const initialState = createInitialState(
      workflowStateId,
      dto.jiraTicketId,
      dto.tenantId,
      dto.projectId,
      dto.userId,
      dto.userRole,
    );
    initialState.langfuseTraceId = langfuseTraceId;

    // Execute the graph asynchronously (non-blocking)
    this.runGraph(workflowStateId, initialState).catch(err => {
      this.logger.error(`Workflow ${workflowStateId} failed: ${err.message}`, err.stack);
    });

    return { workflowStateId };
  }

  /**
   * Resume workflow after a HITL decision has been made.
   */
  async resumeAfterHitl(
    hitlReviewId: string,
    decision: HitlDecision,
    reason: string,
    decidedBy: string,
  ): Promise<void> {
    const review = await this.hitlRepo.findOne({ where: { id: hitlReviewId } });
    if (!review) throw new NotFoundException(`HITL review ${hitlReviewId} not found`);

    // Update review record
    review.decision = decision;
    review.decisionReason = reason;
    review.decidedBy = decidedBy;
    review.decidedAt = new Date();
    review.status = HitlStatus.RESOLVED;
    await this.hitlRepo.save(review);

    // Load workflow state
    const workflowRecord = await this.workflowRepo.findOne({
      where: { id: review.workflowStateId },
    });
    if (!workflowRecord) {
      throw new NotFoundException(`Workflow state ${review.workflowStateId} not found`);
    }

    // Log HITL decision to Langfuse
    this.langfuse.event(
      workflowRecord.langfuseTraceId ?? 'no-trace',
      'hitl_decision',
      { decision, reason, decidedBy },
    );

    // Reconstruct state and resume
    const state: RequirementState = {
      ...(workflowRecord.workflowState as any),
      hitlDecision: decision,
      langfuseTraceId: workflowRecord.langfuseTraceId ?? undefined,
    };

    if (decision === HitlDecision.APPROVED) {
      await this.updateWorkflowNode(workflowRecord.id, WorkflowNode.GENERATE);
      await this.runFromNode(workflowRecord.id, WorkflowNode.GENERATE, state);
    } else if (decision === HitlDecision.REJECTED) {
      await this.updateWorkflowNode(workflowRecord.id, WorkflowNode.ERROR_HANDLER, WorkflowStatus.FAILED);
      this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'workflow_rejected', { reason });
    } else {
      // requested_changes — notify the original requester
      await this.notificationsService.send(
        state.userId,
        NotificationType.REVIEW_REQUIRED,
        'Changes Requested for Requirement',
        `Reviewer requested changes: ${reason}`,
        { jiraTicketId: state.jiraTicketId, hitlReviewId, reason },
      );
      await this.updateWorkflowNode(workflowRecord.id, WorkflowNode.HITL_REVIEW, WorkflowStatus.WAITING_HITL);
    }
  }

  /**
   * Get current workflow state for polling.
   */
  async getWorkflowState(workflowStateId: string): Promise<RequirementWorkflowState> {
    const state = await this.workflowRepo.findOne({ where: { id: workflowStateId } });
    if (!state) throw new NotFoundException(`Workflow ${workflowStateId} not found`);
    return state;
  }

  async listWorkflowsByTenant(tenantId: string, limit = 20): Promise<RequirementWorkflowState[]> {
    return this.workflowRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  // ─── Private: Graph Execution ───────────────────────────────────────

  private async runGraph(workflowStateId: string, initialState: RequirementState): Promise<void> {
    const graph = this.buildGraph();

    try {
      let currentState = { ...initialState };

      for await (const chunk of await graph.stream(currentState)) {
        // Each chunk is { nodeName: partialState }
        for (const [nodeName, partialState] of Object.entries(chunk)) {
          currentState = { ...currentState, ...(partialState as any) };

          const node = this.mapNodeNameToEnum(nodeName);
          await this.persistState(workflowStateId, node, currentState);

          this.logger.debug(`Workflow ${workflowStateId}: completed node '${nodeName}'`);

          // If HITL node was reached, suspend here — resume via resumeAfterHitl()
          if (node === WorkflowNode.HITL_REVIEW) {
            await this.updateWorkflowNode(workflowStateId, WorkflowNode.HITL_REVIEW, WorkflowStatus.WAITING_HITL);
            return;
          }
        }
      }

      await this.updateWorkflowNode(workflowStateId, WorkflowNode.COMPLETED, WorkflowStatus.COMPLETED);
      this.logger.log(`Workflow ${workflowStateId} completed`);
    } catch (err: any) {
      this.logger.error(`Workflow ${workflowStateId} crashed: ${err.message}`);
      await this.workflowRepo.update(workflowStateId, {
        status: WorkflowStatus.FAILED,
        lastError: err.message,
      });
    }
  }

  private async runFromNode(
    workflowStateId: string,
    fromNode: WorkflowNode,
    state: RequirementState,
  ): Promise<void> {
    let currentState = { ...state };

    const nodeHandlers: Record<string, (s: RequirementState) => Promise<Partial<RequirementState>>> = {
      [WorkflowNode.GENERATE]: s => this.generateNode.execute(s),
      [WorkflowNode.EVALUATE]: s => this.evaluateNode.execute(s),
      [WorkflowNode.EXPORT]: s => this.exportNode.execute(s),
    };

    const sequence: WorkflowNode[] = [
      WorkflowNode.GENERATE,
      WorkflowNode.EVALUATE,
      WorkflowNode.EXPORT,
    ];

    let started = false;
    for (const node of sequence) {
      if (node === fromNode) started = true;
      if (!started) continue;

      const handler = nodeHandlers[node];
      if (!handler) continue;

      const partial = await handler(currentState);
      currentState = { ...currentState, ...partial };
      await this.persistState(workflowStateId, node, currentState);
    }

    await this.updateWorkflowNode(workflowStateId, WorkflowNode.COMPLETED, WorkflowStatus.COMPLETED);
  }

  private buildGraph() {
    const graph = new StateGraph<RequirementState>({
      channels: {
        workflowStateId: { value: (a: string, _b: string) => a },
        jiraTicketId: { value: (a: string, _b: string) => a },
        tenantId: { value: (a: string, _b: string) => a },
        projectId: { value: (a: string, _b: string) => a },
        userId: { value: (a: string, _b: string) => a },
        userRole: { value: (a: string, _b: string) => a },
        langfuseTraceId: { value: (_a: any, b: any) => b },
        rawRequirement: { value: (_a: any, b: any) => b },
        extractedFields: { value: (_a: any, b: any) => b },
        scoringResult: { value: (_a: any, b: any) => b },
        nextAction: { value: (_a: any, b: any) => b },
        hitlReviewId: { value: (_a: any, b: any) => b },
        hitlAssignee: { value: (_a: any, b: any) => b },
        hitlDecision: { value: (_a: any, b: any) => b },
        generatedTestCases: { value: (_a: any, b: any) => b },
        generationJobId: { value: (_a: any, b: any) => b },
        evaluationResults: { value: (_a: any, b: any) => b },
        overallEvalScore: { value: (_a: any, b: any) => b },
        exportStatus: { value: (_a: any, b: any) => b },
        exportJobId: { value: (_a: any, b: any) => b },
        errors: { value: (a: string[], b: string[]) => [...(a ?? []), ...(b ?? [])] },
        retryCount: { value: (_a: number, b: number) => b },
        lastError: { value: (_a: any, b: any) => b },
      },
    });

    // Cast to any to bypass LangGraph's strict node-name generics
    // (node names are validated at runtime by LangGraph itself)
    const g = graph as any;

    g.addNode('extract', async (state: any) => this.extractNode.execute(state as RequirementState));
    g.addNode('parse', async (state: any) => this.parseNode.execute(state as RequirementState));
    g.addNode('score', async (state: any) => this.scoreNode.execute(state as RequirementState));
    g.addNode('hitl_review', async (state: any) => this.hitlNode.execute(state as RequirementState));
    g.addNode('generate', async (state: any) => this.generateNode.execute(state as RequirementState));
    g.addNode('evaluate', async (state: any) => this.evaluateNode.execute(state as RequirementState));
    g.addNode('export', async (state: any) => this.exportNode.execute(state as RequirementState));

    g.addEdge(START, 'extract');
    g.addEdge('extract', 'parse');
    g.addEdge('parse', 'score');

    // Conditional routing after score
    g.addConditionalEdges('score', (state: any) => {
      if ((state as RequirementState).nextAction === 'approve') return 'generate';
      if ((state as RequirementState).nextAction === 'hitl') return 'hitl_review';
      return END;
    });

    // HITL suspends the graph — resumed via resumeAfterHitl()
    g.addEdge('hitl_review', END);
    g.addEdge('generate', 'evaluate');

    // Conditional routing after evaluate
    g.addConditionalEdges('evaluate', (state: any) => {
      const action = (state as RequirementState).nextAction;
      if (action === 'reject') return END;
      if (action === 'hitl') return 'hitl_review';
      return 'export';
    });

    g.addEdge('export', END);

    return g.compile();
  }

  private async persistState(
    workflowStateId: string,
    currentNode: WorkflowNode,
    state: RequirementState,
  ): Promise<void> {
    await this.workflowRepo.update(workflowStateId, {
      currentNode,
      workflowState: state as any,
      nextAction: state.nextAction ?? null,
      lastError: state.lastError ?? null,
    });
  }

  private async updateWorkflowNode(
    workflowStateId: string,
    node: WorkflowNode,
    status?: WorkflowStatus,
  ): Promise<void> {
    const update: Partial<RequirementWorkflowState> = { currentNode: node };
    if (status) update.status = status;
    await this.workflowRepo.update(workflowStateId, update);
  }

  private mapNodeNameToEnum(name: string): WorkflowNode {
    const map: Record<string, WorkflowNode> = {
      extract: WorkflowNode.EXTRACT,
      parse: WorkflowNode.PARSE,
      score: WorkflowNode.SCORE,
      hitl_review: WorkflowNode.HITL_REVIEW,
      generate: WorkflowNode.GENERATE,
      evaluate: WorkflowNode.EVALUATE,
      export: WorkflowNode.EXPORT,
    };
    return map[name] ?? WorkflowNode.ERROR_HANDLER;
  }
}
