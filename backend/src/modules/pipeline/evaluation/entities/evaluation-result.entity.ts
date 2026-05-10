import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('evaluation_results')
export class EvaluationResultEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'run_id' })
  runId!: string;

  @Index()
  @Column({ type: 'uuid', name: 'test_case_id' })
  testCaseId!: string;

  @Column({ type: 'varchar', length: 100, name: 'test_case_ref', nullable: true })
  testCaseRef!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  title!: string | null;

  @Column({ type: 'jsonb' })
  metrics!: Record<string, unknown>;

  @Column({ type: 'decimal', precision: 5, scale: 4, name: 'overall_score' })
  overallScore!: string;

  @Column({ type: 'boolean' })
  passed!: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0, name: 'cost_euro' })
  costEuro!: string;

  @Column({ type: 'int', default: 0, name: 'eval_duration_ms' })
  evalDurationMs!: number;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'model_used' })
  modelUsed!: string | null;

  @Column({ type: 'int', default: 0, name: 'prompt_tokens' })
  promptTokens!: number;

  @Column({ type: 'int', default: 0, name: 'completion_tokens' })
  completionTokens!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
