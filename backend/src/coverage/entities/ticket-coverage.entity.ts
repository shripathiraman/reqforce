import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('ticket_coverage')
export class TicketCoverage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'workspace_id', nullable: true })
  workspaceId!: string | null;

  @Column({ type: 'varchar', length: 50, name: 'ticket_id' })
  ticketId!: string;

  @Column({ type: 'text', name: 'ticket_title', nullable: true })
  ticketTitle!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  module!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  priority!: string | null;

  @Column({ type: 'int', default: 0, name: 'test_case_count' })
  testCaseCount!: number;

  @Column({ type: 'int', default: 0, name: 'expected_test_count' })
  expectedTestCount!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0, name: 'coverage_score' })
  coverageScore!: number;

  @Column({ type: 'jsonb', nullable: true, name: 'gap_analysis' })
  gapAnalysis!: any;

  @Column({ type: 'varchar', length: 20, nullable: true, name: 'coverage_status' })
  coverageStatus!: string | null;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP', name: 'last_computed_at' })
  lastComputedAt!: Date;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'sprint_id' })
  sprintId!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
