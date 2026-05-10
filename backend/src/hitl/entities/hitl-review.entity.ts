import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum HitlDecision {
  APPROVED = 'approved',
  REJECTED = 'rejected',
  REQUESTED_CHANGES = 'requested_changes',
}

export enum HitlStatus {
  PENDING = 'pending',
  RESOLVED = 'resolved',
  EXPIRED = 'expired',
}

@Entity('hitl_reviews')
export class HitlReview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId!: string;

  @Index()
  @Column({ type: 'uuid', name: 'workflow_state_id' })
  workflowStateId!: string;

  @Column({ type: 'uuid', name: 'jira_ticket_id' })
  jiraTicketId!: string;

  @Column({ type: 'float', nullable: true, name: 'initial_score' })
  initialScore!: number | null;

  @Column({ type: 'jsonb', nullable: true, name: 'requirement_snapshot' })
  requirementSnapshot!: Record<string, any> | null;

  @Index()
  @Column({ type: 'uuid', name: 'assigned_to' })
  assignedTo!: string;

  @Column({
    type: 'enum',
    enum: HitlStatus,
    default: HitlStatus.PENDING,
    name: 'status',
  })
  status!: HitlStatus;

  @Column({
    type: 'enum',
    enum: HitlDecision,
    nullable: true,
    name: 'decision',
  })
  decision!: HitlDecision | null;

  @Column({ type: 'text', nullable: true, name: 'decision_reason' })
  decisionReason!: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'decided_by' })
  decidedBy!: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'decided_at' })
  decidedAt!: Date | null;

  // SLA: when this task expires if not acted on (default 24h)
  @Column({ type: 'timestamptz', nullable: true, name: 'expires_at' })
  expiresAt!: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
