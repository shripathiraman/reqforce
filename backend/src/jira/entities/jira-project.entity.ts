import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

/**
 * Jira Project Entity
 *
 * Maps to the `jira_projects` table (per backend.md Section 6.1).
 * Represents a Jira project configured for monitoring/polling.
 */
@Entity('jira_projects')
export class JiraProject {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, unique: true, name: 'project_key' })
  projectKey!: string;

  @Column({ type: 'varchar', length: 255, name: 'project_name' })
  projectName!: string;

  @Column({ type: 'varchar', length: 500, name: 'jira_url' })
  jiraUrl!: string;

  @Column({ type: 'boolean', default: true, name: 'polling_enabled' })
  pollingEnabled!: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
