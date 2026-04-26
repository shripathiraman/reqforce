import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  AfterLoad,
} from 'typeorm';
import { normalizeFieldAssignments } from '../interfaces/field-assignment.interface';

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


  @Column({ type: 'boolean', default: true, name: 'polling_enabled' })
  pollingEnabled!: boolean;

  @Column({ type: 'jsonb', default: '[]', name: 'allowed_issue_types' })
  allowedIssueTypes!: string[];

  @Column({ type: 'jsonb', default: '[]', name: 'trigger_statuses' })
  triggerStatuses!: string[];

  @Column({ type: 'varchar', default: 'manual', name: 'sync_mode' })
  syncMode!: 'auto' | 'manual';

  @Column({ type: 'jsonb', default: '[]', name: 'fields_to_extract' })
  fieldsToExtract!: any[];

  @Column({ type: 'jsonb', default: '[]', name: 'conditions' })
  conditions!: any[];

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @AfterLoad()
  normalizeFields() {
    if (this.fieldsToExtract) {
      this.fieldsToExtract = normalizeFieldAssignments(this.fieldsToExtract);
    }
  }
}
