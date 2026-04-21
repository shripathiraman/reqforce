import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('jira_project_configs')
export class JiraProjectConfig {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, unique: true, name: 'project_key' })
  projectKey!: string;

  @Column({ type: 'jsonb', default: '[]', name: 'allowed_issue_types' })
  allowedIssueTypes!: string[];

  @Column({ type: 'jsonb', default: '[]', name: 'trigger_statuses' })
  triggerStatuses!: string[];

  @Column({ type: 'boolean', default: false, name: 'auto_generate' })
  autoGenerate!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
