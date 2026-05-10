import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsString, IsNumber, IsEnum, IsOptional, IsDateString, Min, Max } from 'class-validator';
import { LlmProvider, LlmActionType, LlmCallStatus, RelatedEntityType } from '../../llm/entities/token-usage.entity';

export class TokenUsageDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', description: 'Token usage record ID' })
  @IsUUID()
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001', description: 'User ID' })
  @IsUUID()
  userId!: string;

  @ApiPropertyOptional({ example: 'john@example.com', description: 'User email (joined from users table)' })
  userEmail?: string;

  @ApiPropertyOptional({ example: 'John Doe', description: 'User display name' })
  userName?: string;

  @ApiProperty({ example: 'openai', enum: LlmProvider, description: 'LLM provider' })
  @IsEnum(LlmProvider)
  provider!: LlmProvider;

  @ApiProperty({ example: 'gpt-4o', description: 'Model identifier' })
  @IsString()
  model!: string;

  @ApiProperty({ example: 'generation', enum: LlmActionType, description: 'Action type' })
  @IsEnum(LlmActionType)
  actionType!: LlmActionType;

  @ApiProperty({ example: 1500, description: 'Input tokens used' })
  @IsNumber()
  @Min(0)
  inputTokens!: number;

  @ApiProperty({ example: 500, description: 'Output tokens generated' })
  @IsNumber()
  @Min(0)
  outputTokens!: number;

  @ApiProperty({ example: 1000, description: 'Tokens saved by provider caching' })
  @IsNumber()
  @Min(0)
  cachedInputTokens!: number;

  @ApiProperty({ example: false, description: 'Whether served from internal cache' })
  isCached!: boolean;

  @ApiProperty({ example: 0.045, description: 'Cost in EUR' })
  @IsNumber()
  @Min(0)
  costEuro!: number;

  @ApiProperty({ example: 1234, description: 'Latency in milliseconds' })
  @IsNumber()
  @Min(0)
  latencyMs!: number;

  @ApiProperty({ example: 'success', enum: LlmCallStatus, description: 'Call status' })
  @IsEnum(LlmCallStatus)
  status!: LlmCallStatus;

  @ApiPropertyOptional({ example: 'test_case', enum: RelatedEntityType, description: 'Related entity type' })
  @IsOptional()
  @IsEnum(RelatedEntityType)
  relatedEntityType?: RelatedEntityType | null;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440002', description: 'Related entity ID' })
  @IsOptional()
  @IsUUID()
  relatedEntityId?: string | null;

  @ApiProperty({ example: '2026-04-17T15:30:00Z', description: 'Creation timestamp' })
  createdAt!: Date;
}

export class ActionTypeBreakdownSummaryDto {
  @ApiProperty({ example: 25.50, description: 'Total cost for this action type' })
  cost!: number;

  @ApiProperty({ example: 12500, description: 'Total tokens for this action type' })
  totalTokens!: number;

  @ApiProperty({ example: 42, description: 'Number of calls' })
  calls!: number;
}

export class ProviderBreakdownSummaryDto extends ActionTypeBreakdownSummaryDto {}

export class DailyCostEntryDto {
  @ApiProperty({ example: '2026-04-17', description: 'Date (YYYY-MM-DD)' })
  date!: string;

  @ApiProperty({ example: 12.50, description: 'Cost for this day' })
  cost!: number;

  @ApiProperty({ example: 5000, description: 'Total tokens for this day' })
  totalTokens!: number;

  @ApiProperty({ example: 25, description: 'Number of calls' })
  calls!: number;
}

export class TokenUsageSummaryDto {
  @ApiProperty({ example: 42.50, description: 'Total cost spent in period' })
  totalCost!: number;

  @ApiProperty({ example: 125000, description: 'Total tokens used' })
  totalTokens!: number;

  @ApiProperty({ example: 127, description: 'Total API calls' })
  totalCalls!: number;

  @ApiProperty({ example: 1234.5, description: 'Average latency in milliseconds' })
  avgLatencyMs!: number;

  @ApiProperty({ example: 50000, description: 'Total tokens saved by caching' })
  totalTokensSaved!: number;

  @ApiProperty({ example: 15.5, description: 'Cache hit rate percentage' })
  cacheHitRate!: number;

  @ApiProperty({
    example: {
      generation: { cost: 25.50, totalTokens: 75000, calls: 42 },
      chatbot_query: { cost: 12.50, totalTokens: 35000, calls: 60 },
      parsing: { cost: 4.00, totalTokens: 15000, calls: 25 },
      intent: { cost: 0.50, totalTokens: 0, calls: 0 },
    },
    description: 'Cost breakdown by action type',
  })
  byActionType!: Record<string, ActionTypeBreakdownSummaryDto>;

  @ApiProperty({
    example: {
      openai: { cost: 30.00, totalTokens: 80000, calls: 80 },
      groq: { cost: 12.50, totalTokens: 45000, calls: 47 },
    },
    description: 'Cost breakdown by provider',
  })
  byProvider!: Record<string, ProviderBreakdownSummaryDto>;

  @ApiProperty({
    example: [
      { date: '2026-04-17', cost: 5.20, totalTokens: 15000, calls: 30 },
      { date: '2026-04-16', cost: 4.80, totalTokens: 12000, calls: 28 },
    ],
    description: 'Daily cost trend (last 30 days)',
  })
  dailyCost!: DailyCostEntryDto[];
}

export class PaginationMetadataDto {
  @ApiProperty({ example: 1, description: 'Current page number' })
  page!: number;

  @ApiProperty({ example: 10, description: 'Items per page' })
  limit!: number;

  @ApiProperty({ example: 127, description: 'Total number of items' })
  total!: number;

  @ApiProperty({ example: 13, description: 'Total number of pages' })
  totalPages!: number;
}

export class PaginatedTokenUsageResponseDto {
  @ApiProperty({ type: [TokenUsageDto], description: 'Array of token usage records' })
  data!: TokenUsageDto[];

  @ApiProperty({ type: PaginationMetadataDto, description: 'Pagination metadata' })
  pagination!: PaginationMetadataDto;
}

export class TokenUsageQueryDto {
  @ApiPropertyOptional({ example: 1, description: 'Page number (1-indexed)' })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 10, description: 'Items per page (1-100)' })
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional({ example: '2026-04-01', description: 'Start date (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-04-30', description: 'End date (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ example: 'openai', enum: LlmProvider, description: 'Filter by provider' })
  @IsOptional()
  @IsEnum(LlmProvider)
  provider?: LlmProvider;

  @ApiPropertyOptional({ example: 'generation', enum: LlmActionType, description: 'Filter by action type' })
  @IsOptional()
  @IsEnum(LlmActionType)
  actionType?: LlmActionType;

  @ApiPropertyOptional({ example: 'success', enum: LlmCallStatus, description: 'Filter by status' })
  @IsOptional()
  @IsEnum(LlmCallStatus)
  status?: LlmCallStatus;

  @ApiPropertyOptional({ example: 'createdAt', description: 'Sort field' })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ example: 'DESC', description: 'Sort order (ASC or DESC)' })
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}
