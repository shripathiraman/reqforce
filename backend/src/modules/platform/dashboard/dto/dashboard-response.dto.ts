import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StatusCountDto {
  @ApiProperty({ example: 45 })
  pending_review?: number;

  @ApiProperty({ example: 120 })
  approved?: number;

  @ApiProperty({ example: 15 })
  rejected?: number;

  @ApiProperty({ example: 5 })
  archived?: number;
}

export class TestCaseStatsResponseDto {
  @ApiProperty({ example: 185 })
  total!: number;

  @ApiProperty({ description: 'Count per status', example: { pending_review: 45, approved: 120, rejected: 15, archived: 5 } })
  byStatus!: Record<string, number>;

  @ApiProperty({ description: 'Count per type', example: { positive: 80, negative: 50, boundary: 30, edge_case: 25 } })
  byType!: Record<string, number>;

  @ApiProperty({ description: 'Count per priority', example: { high: 40, medium: 100, low: 45 } })
  byPriority!: Record<string, number>;

  @ApiProperty({ example: 88.89, description: 'Percentage of approved vs total reviewed' })
  approvalRate!: number;
}

export class GenerationStatsResponseDto {
  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ description: 'Count per job status', example: { queued: 2, processing: 1, completed: 35, failed: 3, cancelled: 1 } })
  byStatus!: Record<string, number>;

  @ApiProperty({ example: 45.5, description: 'Average generation duration in seconds (completed jobs only)' })
  averageDurationSeconds!: number;
}

export class TopModuleDto {
  @ApiProperty({ example: 'Authentication' })
  module!: string;

  @ApiProperty({ example: 25 })
  count!: number;
}

export class TicketStatsResponseDto {
  @ApiProperty({ example: 85 })
  total!: number;

  @ApiProperty({ description: 'Count per ticket status', example: { new: 5, ready_for_generation: 20, completed: 60 } })
  byStatus!: Record<string, number>;

  @ApiProperty({ type: [TopModuleDto], description: 'Top 10 modules by ticket count' })
  topModules!: TopModuleDto[];
}

export class BudgetStatusDto {
  @ApiProperty({ example: 45.67, description: 'Total cost spent in current period' })
  totalCost!: number;

  @ApiProperty({ example: 100, description: 'Monthly budget limit' })
  limit!: number;

  @ApiProperty({ example: 45.67, description: 'Percentage of budget consumed' })
  percentage!: number;

  @ApiProperty({ example: 'EUR' })
  currency!: string;
}

export class TokenUsageDto {
  @ApiProperty({ example: 125000, description: 'Total input tokens used' })
  inputTokens!: number;

  @ApiProperty({ example: 85000, description: 'Total output tokens used' })
  outputTokens!: number;

  @ApiProperty({ example: 42.50, description: 'Total cost in EUR' })
  totalCost!: number;
}

export class DashboardMetricsResponseDto {
  @ApiProperty({ type: TestCaseStatsResponseDto })
  testCases!: TestCaseStatsResponseDto;

  @ApiProperty({ type: GenerationStatsResponseDto })
  generation!: GenerationStatsResponseDto;

  @ApiProperty({ type: TicketStatsResponseDto })
  tickets!: TicketStatsResponseDto;

  @ApiProperty({ type: BudgetStatusDto })
  budget!: BudgetStatusDto;

  @ApiProperty({ type: TokenUsageDto })
  tokenUsage!: TokenUsageDto;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  lastUpdated!: string;
}
