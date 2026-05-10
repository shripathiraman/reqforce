import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

/**
 * Notification Entity
 *
 * Maps to the `notifications` table (per backend.md Section 6.1).
 */
export enum NotificationType {
  TICKET_DETECTED = 'ticket_detected',
  GENERATION_COMPLETE = 'generation_complete',
  GENERATION_FAILED = 'generation_failed',
  APPROVAL_NEEDED = 'approval_needed',
  BUDGET_ALERT = 'budget_alert',
  EXPORT_READY = 'export_ready',
  TEST_CASE_APPROVED = 'test_case_approved',
  TEST_CASE_REJECTED = 'test_case_rejected',
  PARSING_FAILED = 'parsing_failed',
  SCORING_FAILED = 'scoring_failed',
  REVIEW_REQUIRED = 'review_required',
  TICKET_REJECTED = 'ticket_rejected',
  HITL_REVIEW_REQUIRED = 'hitl_review_required',
}

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'enum', enum: NotificationType })
  type!: NotificationType;

  @Column({ type: 'varchar', length: 500 })
  title!: string;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, any> | null;

  @Column({ type: 'boolean', default: false, name: 'is_read' })
  isRead!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true, name: 'read_at' })
  readAt!: Date | null;
}
