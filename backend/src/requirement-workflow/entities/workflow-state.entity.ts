import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum WorkflowNode {
  EXTRACT = 'extract',
  PARSE = 'parse',
  SCORE = 'score',
  HITL_REVIEW = 'hitl_review',
  GENERATE = 'generate',
  EVALUATE = 'evaluate',
  EXPORT = 'export',
  ERROR_HANDLER = 'error_handler',
  COMPLETED = 'completed',
}

export enum WorkflowStatus {
  RUNNING = 'running',
  WAITING_HITL = 'waiting_hitl',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('requirement_workflow_states')
export class RequirementWorkflowState {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId!: string;

  @Index()
  @Column({ type: 'uuid', name: 'jira_ticket_id' })
  jiraTicketId!: string;

  @Column({ type: 'jsonb', name: 'workflow_state' })
  workflowState!: Record<string, any>;

  @Column({
    type: 'enum',
    enum: WorkflowNode,
    default: WorkflowNode.EXTRACT,
    name: 'current_node',
  })
  currentNode!: WorkflowNode;

  @Column({ type: 'text', array: true, default: '{}', name: 'previous_nodes' })
  previousNodes!: string[];

  @Column({
    type: 'enum',
    enum: WorkflowStatus,
    default: WorkflowStatus.RUNNING,
    name: 'status',
  })
  status!: WorkflowStatus;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'next_action' })
  nextAction!: string | null;

  @Column({ type: 'int', default: 0, name: 'retry_count' })
  retryCount!: number;

  @Column({ type: 'text', nullable: true, name: 'last_error' })
  lastError!: string | null;

  // Langfuse trace ID for this workflow run
  @Column({ type: 'varchar', length: 255, nullable: true, name: 'langfuse_trace_id' })
  langfuseTraceId!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
