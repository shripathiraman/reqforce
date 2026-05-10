import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Supported Jira webhook event types.
 */
export enum JiraWebhookEvent {
  ISSUE_CREATED = 'jira:issue_created',
  ISSUE_UPDATED = 'jira:issue_updated',
  ISSUE_DELETED = 'jira:issue_deleted',
  SPRINT_STARTED = 'jira:sprint_started',
  SPRINT_CLOSED = 'jira:sprint_closed',
}

/**
 * Tracks a Jira webhook registration.
 *
 * The admin creates a record here, copies the generated callbackUrl,
 * and pastes it into Jira → Settings → System → WebHooks.
 */
@Entity('jira_webhooks')
export class JiraWebhook {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  /** Jira-side webhook ID (set after external registration, if known). */
  @Column({ type: 'varchar', length: 255, nullable: true, name: 'jira_webhook_id' })
  jiraWebhookId!: string | null;

  /** Our generated callback URL that Jira should POST to. */
  @Column({ type: 'varchar', length: 500, name: 'callback_url' })
  callbackUrl!: string;

  /** Events this webhook listens for. */
  @Column({ type: 'simple-array' })
  events!: string[];

  /** HMAC secret for payload verification. */
  @Column({ type: 'varchar', length: 255 })
  secret!: string;

  /** Scope to a specific project key, or null for all projects. */
  @Column({ type: 'varchar', length: 50, nullable: true, name: 'project_key' })
  projectKey!: string | null;

  @Column({ type: 'boolean', default: true })
  active!: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy!: string;

  @Column({ type: 'timestamptz', nullable: true, name: 'last_triggered_at' })
  lastTriggeredAt!: Date | null;

  @Column({ type: 'int', default: 0, name: 'trigger_count' })
  triggerCount!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
