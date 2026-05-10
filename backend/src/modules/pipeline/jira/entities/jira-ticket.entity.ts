import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Jira Ticket Entity
 *
 * Maps to the `jira_tickets` table (per backend.md Section 6.1).
 * Stores raw and parsed Jira ticket data with lifecycle status tracking.
 */
export enum JiraTicketStatus {
  READY_FOR_PARSING = 'ready_for_parsing',
  PARSING = 'parsing',
  SCORING = 'scoring',
  REVIEW_REQUIRED = 'review_required',
  GENERATION_QUEUED = 'generation_queued',
  GENERATING = 'generating',
  GENERATED = 'generated',
  REJECTED = 'rejected',
  NEEDS_FIX = 'needs_fix',
  CANCELLED = 'cancelled',
  REPROCESSING_REQUIRED = 'reprocessing_required',
  NEW = 'new',
  UPDATED = 'updated',
  COMPLETED = 'completed',
  READY_FOR_GENERATION = 'ready_for_generation',
  SKIPPED = 'skipped',
}

@Entity('jira_tickets')
export class JiraTicket {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, unique: true, name: 'jira_key' })
  jiraKey!: string;

  @Column({ type: 'varchar', length: 100, name: 'jira_id' })
  jiraId!: string;

  @Column({ type: 'uuid', name: 'project_id' })
  projectId!: string;

  @Column({ type: 'varchar', length: 500 })
  summary!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'varchar', length: 100, name: 'jira_status', nullable: true })
  jiraStatus!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  priority!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'issue_type' })
  issueType!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  assignee!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reporter!: string | null;

  @Column({ type: 'float', nullable: true, name: 'story_points' })
  storyPoints!: number | null;

  @Column({ type: 'jsonb', nullable: true })
  labels!: string[] | null;

  @Column({ type: 'jsonb', nullable: true, name: 'custom_fields' })
  customFields!: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, name: 'raw_content' })
  rawContent!: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, name: 'parsed_fields' })
  parsedFields!: Record<string, any> | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  module!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'sprint_id' })
  sprintId!: string | null;

  @Column({ type: 'jsonb', nullable: true, name: 'acceptance_criteria' })
  acceptanceCriteria!: string[] | null;

  @Column({
    type: 'enum',
    enum: JiraTicketStatus,
    default: JiraTicketStatus.NEW,
  })
  status!: JiraTicketStatus;

  @Column({ type: 'timestamptz', nullable: true, name: 'fetched_at' })
  fetchedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'parsed_at' })
  parsedAt!: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'fetched_by' })
  fetchedBy!: string | null;

  @Column({ type: 'smallint', nullable: true, name: 'requirement_score' })
  requirementScore!: number | null;

  @Column({ type: 'smallint', nullable: true, name: 'requirement_score_pct' })
  requirementScorePct!: number | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'requirement_scored_at' })
  requirementScoredAt!: Date | null;

  @Column({ type: 'jsonb', nullable: true, name: 'requirement_evaluation' })
  requirementEvaluation!: Record<string, any> | null;

  @Column({ type: 'smallint', default: 1, name: 'requirement_score_version' })
  requirementScoreVersion!: number;

  @Column({ type: 'int', default: 0, name: 'parse_retry_count' })
  parseRetryCount!: number;

  @Column({ type: 'int', default: 0, name: 'score_retry_count' })
  scoreRetryCount!: number;

  @Column({ type: 'boolean', nullable: true, name: 'hitl_required' })
  hitlRequired!: boolean | null;

  @Column({ type: 'text', nullable: true, name: 'last_error' })
  lastError!: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'content_changed_at' })
  contentChangedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

export function getRequirementScoreLabel(
  score: number | null | undefined,
  pct: number | null | undefined,
): string {
  if (score === null || score === undefined) return 'Unscored';
  const p = pct ?? 0;
  if (p >= 80) return 'Auto-Generate Ready';
  if (p >= 60) return 'Needs Improvement';
  return 'Poor';
}
