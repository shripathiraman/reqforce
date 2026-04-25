import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EvaluationRunStatus } from '../entities/evaluation-run.entity';
import { EvaluationMetricSet } from './trigger-evaluation.dto';

export class EvaluationTriggerResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  runId!: string;

  @ApiProperty({ example: 5 })
  testCaseCount!: number;

  @ApiProperty({ example: 0.015 })
  estimatedCostEuro!: number;

  @ApiProperty({ example: 30 })
  estimatedDurationSeconds!: number;

  @ApiProperty({ enum: EvaluationRunStatus, example: EvaluationRunStatus.QUEUED })
  status!: EvaluationRunStatus;

  @ApiProperty({ enum: EvaluationMetricSet, example: EvaluationMetricSet.FULL })
  metricSet!: EvaluationMetricSet;
}

export class EvaluationMetricResultDto {
  @ApiProperty({ example: 0.95 })
  score!: number;

  @ApiProperty({ example: 'High structural quality' })
  reasoning!: string;

  @ApiProperty({ example: true })
  passed!: boolean;
}

export class EvaluationResultResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  testCaseId!: string;

  @ApiPropertyOptional({ example: 'TC-1' })
  testCaseRef?: string;

  @ApiProperty({ example: 'User Login with valid credentials' })
  title!: string;

  @ApiProperty({ example: 0.92 })
  overallScore!: number;

  @ApiProperty({ example: true })
  passed!: boolean;

  @ApiProperty({ additionalProperties: { type: 'object' } })
  metrics!: Record<string, EvaluationMetricResultDto>;

  @ApiProperty({ example: 0.003 })
  costEuro!: number;

  @ApiProperty({ example: 5400 })
  evalDurationMs!: number;

  @ApiProperty({ example: 'gpt-4o' })
  modelUsed!: string;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  evaluatedAt!: Date;
}

export class EvaluationRunResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  runId!: string;

  @ApiProperty({ enum: EvaluationRunStatus, example: EvaluationRunStatus.COMPLETED })
  status!: EvaluationRunStatus;

  @ApiPropertyOptional({ example: '2026-04-16T15:00:00.000Z' })
  startedAt?: Date;

  @ApiPropertyOptional({ example: '2026-04-16T15:01:00.000Z' })
  completedAt?: Date;

  @ApiProperty({ enum: EvaluationMetricSet, example: EvaluationMetricSet.FULL })
  metricSet!: EvaluationMetricSet;

  @ApiProperty({ example: 5 })
  testCaseCount!: number;

  @ApiProperty({ example: 5 })
  passedCount!: number;

  @ApiProperty({ example: 0 })
  failedCount!: number;

  @ApiPropertyOptional({ example: 0.92 })
  averageScore?: number | null;

  @ApiProperty({ example: 0.015 })
  actualCostEuro!: number;

  @ApiPropertyOptional({ example: 'Timeout error' })
  errorMessage?: string;

  @ApiProperty({ type: [EvaluationResultResponseDto] })
  results!: EvaluationResultResponseDto[];
}
