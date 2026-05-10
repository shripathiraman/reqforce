import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HitlReview, HitlStatus } from '../../../workspace/hitl/entities/hitl-review.entity';
import { NotificationsService } from '../../../platform/notifications/notifications.service';
import { NotificationType } from '../../../platform/notifications/entities/notification.entity';
import { UsersService } from '../../../identity/users/users.service';
import { UserRole } from '../../../identity/users/entities/user.entity';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState } from '../requirement-state.interface';

@Injectable()
export class HitlNode {
  private readonly logger = new Logger(HitlNode.name);

  constructor(
    @InjectRepository(HitlReview)
    private readonly hitlRepo: Repository<HitlReview>,
    private readonly notificationsService: NotificationsService,
    private readonly usersService: UsersService,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    try {
      // Find an available QA Lead to assign the review to
      const assignee = await this.resolveAssignee(state.tenantId, state.userId);

      // Create the HITL review task
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24); // 24-hour SLA

      const review = this.hitlRepo.create({
        tenantId: state.tenantId,
        workflowStateId: state.workflowStateId,
        jiraTicketId: state.jiraTicketId,
        initialScore: state.scoringResult?.score ?? null,
        requirementSnapshot: state.extractedFields as any,
        assignedTo: assignee,
        status: HitlStatus.PENDING,
        expiresAt,
      });

      const savedReview = await this.hitlRepo.save(review);

      // Notify the assignee
      await this.notificationsService.send(
        assignee,
        NotificationType.REVIEW_REQUIRED,
        'Requirement Review Required',
        `Requirement needs your review (score: ${state.scoringResult?.score ?? 'N/A'}%). Please review within 24 hours.`,
        {
          jiraTicketId: state.jiraTicketId,
          hitlReviewId: savedReview.id,
          workflowStateId: state.workflowStateId,
          score: state.scoringResult?.score,
        },
      );

      this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'hitl_created', {
        hitlReviewId: savedReview.id,
        assignedTo: assignee,
        score: state.scoringResult?.score,
      });

      this.logger.log(
        `HITL review created: ${savedReview.id} assigned to ${assignee} for ticket ${state.jiraTicketId}`,
      );

      return {
        hitlReviewId: savedReview.id,
        hitlAssignee: assignee,
        // Workflow is now SUSPENDED — resumes when human submits decision
      };
    } catch (err: any) {
      this.logger.error(`HITL node failed: ${err.message}`);
      return {
        errors: [...state.errors, `HITL setup failed: ${err.message}`],
        lastError: err.message,
      };
    }
  }

  /**
   * Find a QA Lead in the same tenant to assign the review to.
   * Falls back to the requesting user if no QA Lead is found.
   */
  private async resolveAssignee(tenantId: string, fallbackUserId: string): Promise<string> {
    try {
      const { data: users } = await this.usersService.findAll(1, 100);
      const qaLeads = users.filter(
        (u: any) => u.role === UserRole.QA_LEAD && (u.tenantId === tenantId || !u.tenantId),
      );
      if (qaLeads.length) {
        // Simple round-robin: pick based on modulo of current timestamp
        return qaLeads[Date.now() % qaLeads.length].id;
      }
    } catch {
      // fallthrough
    }
    return fallbackUserId;
  }
}
