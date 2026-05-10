import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';

/**
 * User Entity
 *
 * Maps to the `users` table (per backend.md Section 6.1).
 *
 * Roles:
 *   - admin: full system access
 *   - qa_lead: approve/reject test cases, manage generation
 *   - qa_tester: generate test cases, use chatbot
 *   - viewer: read-only access
 */
export enum UserRole {
  ADMIN = 'admin',
  QA_LEAD = 'qa_lead',
  QA_TESTER = 'qa_tester',
  VIEWER = 'viewer',
}

export enum UserStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  DELETED = 'deleted',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 255, name: 'password_hash' })
  passwordHash!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.QA_TESTER,
  })
  role!: UserRole;

  @Column({
    type: 'text',
    nullable: true,
    name: 'jira_api_token_encrypted',
  })
  jiraApiTokenEncrypted!: string | null;

  @Column({
    type: 'varchar',
    length: 1000,
    nullable: true,
    name: 'primary_llm_api_key',
  })
  primaryLlmApiKeyEncrypted!: string | null;

  @Column({
    type: 'varchar',
    length: 1000,
    nullable: true,
    name: 'fallback_llm_api_key',
  })
  fallbackLlmApiKeyEncrypted!: string | null;

  @Column({
    type: 'enum',
    enum: UserStatus,
    default: UserStatus.ACTIVE,
  })
  status!: UserStatus;

  @Column({
    type: 'varchar',
    length: 512,
    nullable: true,
    name: 'refresh_token',
  })
  refreshToken!: string | null;

  @Column({
    type: 'boolean',
    default: false,
    name: 'must_change_password',
  })
  mustChangePassword!: boolean;

  // Multi-tenancy: which tenant this user belongs to
  @Index()
  @Column({
    type: 'uuid',
    name: 'tenant_id',
    nullable: true,
    default: '00000000-0000-0000-0000-000000000001',
  })
  tenantId!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
