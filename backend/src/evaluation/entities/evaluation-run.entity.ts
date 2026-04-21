import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum EvaluationRunStatus {
  QUEUED = 'queued',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('evaluation_runs')
export class EvaluationRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'enum', enum: EvaluationRunStatus, default: EvaluationRunStatus.QUEUED })
  status!: EvaluationRunStatus;

  @Column({ type: 'varchar', length: 20, default: 'lite', name: 'metric_set' })
  metricSet!: string;

  @Column({ type: 'int', name: 'test_case_count' })
  testCaseCount!: number;

  @Column({ type: 'int', name: 'passed_count', default: 0 })
  passedCount!: number;

  @Column({ type: 'int', name: 'failed_count', default: 0 })
  failedCount!: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true, name: 'average_score' })
  averageScore!: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0, name: 'estimated_cost_euro' })
  estimatedCostEuro!: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0, name: 'actual_cost_euro' })
  actualCostEuro!: string;

  @Column({ type: 'uuid', nullable: true, name: 'requested_by' })
  requestedBy!: string | null;

  @Column({ type: 'text', nullable: true, name: 'error_message' })
  errorMessage!: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'started_at' })
  startedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'completed_at' })
  completedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
