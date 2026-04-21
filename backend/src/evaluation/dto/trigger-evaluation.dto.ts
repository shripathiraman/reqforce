import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsUUID } from 'class-validator';

export enum EvaluationMetricSet {
  LITE = 'lite',
  FULL = 'full',
}

export enum EvaluationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
}

export class TriggerEvaluationDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @IsUUID('4', { each: true })
  testCaseIds!: string[];

  @ApiPropertyOptional({ enum: EvaluationMetricSet, default: EvaluationMetricSet.LITE })
  @IsOptional()
  @IsEnum(EvaluationMetricSet)
  metricSet: EvaluationMetricSet = EvaluationMetricSet.LITE;

  @ApiPropertyOptional({ enum: EvaluationPriority, default: EvaluationPriority.NORMAL })
  @IsOptional()
  @IsEnum(EvaluationPriority)
  priority: EvaluationPriority = EvaluationPriority.NORMAL;
}
