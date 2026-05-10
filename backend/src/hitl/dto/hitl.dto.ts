import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HitlDecision, HitlStatus } from '../entities/hitl-review.entity';

export class SubmitHitlDecisionDto {
  @ApiProperty({ enum: HitlDecision })
  @IsEnum(HitlDecision)
  decision!: HitlDecision;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class HitlReviewResponseDto {
  id!: string;
  tenantId!: string;
  workflowStateId!: string;
  jiraTicketId!: string;
  initialScore!: number | null;
  assignedTo!: string;
  status!: HitlStatus;
  decision!: HitlDecision | null;
  decisionReason!: string | null;
  decidedAt!: Date | null;
  expiresAt!: Date | null;
  createdAt!: Date;
}
