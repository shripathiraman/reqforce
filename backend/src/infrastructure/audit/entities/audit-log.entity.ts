import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Audit Log Entity
 *
 * Maps to the `audit_logs` table (per backend.md Section 6.1).
 * Immutable — no updates, no deletes.
 * Records every user action with before/after snapshots.
 */
export enum AuditActionType {
  LOGIN = 'login',
  GENERATE = 'generate',
  APPROVE = 'approve',
  REJECT = 'reject',
  EDIT = 'edit',
  NEW = 'new',
  DELETE = 'delete',
  REGENERATE = 'regenerate',
  EXPORT = 'export',
  CONFIG_CHANGE = 'config_change',
  USER_CREATE = 'user_create',
  USER_UPDATE = 'user_update',
  PARSE = 'parse',
  PASSWORD_CHANGED = 'password_changed',
  INTEGRATION_CONNECTED = 'integration_connected',
  TEMPLATE_CREATE = 'template_create',
  TEMPLATE_UPDATE = 'template_update',
  TEMPLATE_DELETE = 'template_delete',
  SCORING_CONFIG_UPDATE = 'scoring_config_update',
  SCORING_CONFIG_ROLLBACK = 'scoring_config_rollback',
}

export enum AuditEntityType {
  TEST_CASE = 'test_case',
  TEST_STEP = 'test_step',
  JIRA_TICKET = 'jira_ticket',
  USER = 'user',
  SETTINGS = 'settings',
  CONFIGURATION = 'configuration',
  EXPORT = 'export',
  TEMPLATE = 'template',
  SCORING_CONFIG = 'scoring_config',
}

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'varchar', length: 255, name: 'user_name', default: 'System' })
  userName!: string;

  @Column({ type: 'varchar', length: 50, name: 'user_role' })
  userRole!: string;

  @Index()
  @Column({ type: 'enum', enum: AuditActionType, name: 'action_type' })
  actionType!: AuditActionType;

  @Index()
  @Column({ type: 'enum', enum: AuditEntityType, name: 'entity_type' })
  entityType!: AuditEntityType;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'entity_id' })
  entityId!: string | null;

  @Column({ type: 'jsonb', nullable: true, name: 'before_snapshot' })
  beforeSnapshot!: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, name: 'after_snapshot' })
  afterSnapshot!: Record<string, any> | null;

  @Column({ type: 'varchar', length: 45, nullable: true, name: 'ip_address' })
  ipAddress!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'user_agent' })
  userAgent!: string | null;

  @Index()
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  // No updated_at — immutable, no deletes
}
