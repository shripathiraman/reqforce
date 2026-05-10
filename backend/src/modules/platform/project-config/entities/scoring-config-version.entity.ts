import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('scoring_config_versions')
@Index(['configId', 'isCurrent'])
export class ScoringConfigVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'config_id' })
  configId!: string;

  // Full snapshot of ProjectScoringConfig at the time of this version
  @Column({ type: 'jsonb', name: 'config_snapshot' })
  configSnapshot!: Record<string, any>;

  @Column({ type: 'uuid', name: 'changed_by' })
  changedBy!: string;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'change_summary' })
  changeSummary!: string | null;

  // True only for the latest version of a given config
  @Column({ type: 'boolean', default: false, name: 'is_current' })
  isCurrent!: boolean;

  @Column({ type: 'boolean', default: true, name: 'can_rollback' })
  canRollback!: boolean;

  // Immutable — no updated_at
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
