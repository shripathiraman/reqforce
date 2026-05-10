import { ApiProperty } from '@nestjs/swagger';

export class DimensionScore {
  @ApiProperty({ example: 1 })
  score!: number;

  @ApiProperty({ example: 1 })
  max!: number;

  @ApiProperty({ example: 'Meets criteria' })
  notes!: string;
}

export class Breakdown {
  @ApiProperty({ type: DimensionScore })
  title!: DimensionScore;

  @ApiProperty({ type: DimensionScore })
  businessValue!: DimensionScore;

  @ApiProperty({ type: DimensionScore })
  acceptanceCriteria!: DimensionScore;

  @ApiProperty({ type: DimensionScore })
  clarityConstraints!: DimensionScore;
}

export class RequirementEvaluation {
  @ApiProperty({ example: 8 })
  totalScore!: number;

  @ApiProperty({ example: 89 })
  totalPct!: number;

  @ApiProperty({ type: Breakdown })
  breakdown!: Breakdown;

  @ApiProperty({ example: ['Add negative AC'] })
  improvements!: string[];

  @ApiProperty({ example: 'As a user...' })
  revisedStoryProposal!: string;

  @ApiProperty({ example: true })
  autoGenerateTriggered!: boolean;

  // Hybrid scoring fields (optional — populated when hybrid engine is active)
  @ApiProperty({ example: 7, required: false })
  rulesScore?: number;

  @ApiProperty({ example: 1, required: false })
  llmAdjustment?: number;

  @ApiProperty({ example: 85, required: false })
  confidence?: number;

  @ApiProperty({ enum: ['QUICK_FIX', 'MAJOR_REVISION', 'READY'], required: false })
  improvementStrategy?: 'QUICK_FIX' | 'MAJOR_REVISION' | 'READY';

  @ApiProperty({ example: 'Score adjusted upward as constraints are well-defined', required: false })
  llmAnalysis?: string;

  @ApiProperty({ example: false, required: false })
  hitlRequired?: boolean;

  @ApiProperty({ example: 'LLM confidence 55% below threshold 70% — reverted to deterministic rule engine', required: false })
  hitlReason?: string;
}

export class ScoreTicketResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  ticketId!: string;

  @ApiProperty({ example: 8 })
  requirementScore!: number;

  @ApiProperty({ example: 89 })
  requirementScorePct!: number;

  @ApiProperty({ example: 'Excellent' })
  requirementScoreLabel!: string;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  requirementScoredAt!: Date | string;

  @ApiProperty({ type: RequirementEvaluation })
  requirementEvaluation!: RequirementEvaluation;
}
