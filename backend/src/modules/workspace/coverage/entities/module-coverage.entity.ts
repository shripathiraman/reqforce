import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('module_coverage')
export class ModuleCoverage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'workspace_id', nullable: true })
  workspaceId!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'sprint_id' })
  sprintId!: string | null;

  @Column({ type: 'varchar', length: 100, name: 'module_name' })
  moduleName!: string;

  @Column({ type: 'int', default: 0, name: 'total_tickets' })
  totalTickets!: number;

  @Column({ type: 'int', default: 0, name: 'covered_tickets' })
  coveredTickets!: number;

  @Column({ type: 'int', default: 0, name: 'partial_tickets' })
  partialTickets!: number;

  @Column({ type: 'int', default: 0, name: 'missing_tickets' })
  missingTickets!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0, name: 'avg_coverage_score' })
  avgCoverageScore!: number;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP', name: 'computed_at' })
  computedAt!: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
