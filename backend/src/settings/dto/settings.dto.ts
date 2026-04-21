import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsIn,
  IsObject,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// ─── LLM Settings ────────────────────────────────────────────

export class LlmProviderConfigDto {
  @ApiProperty({ example: 'openai', description: 'Provider name (openai, groq, anthropic, testleaf, gemini)' })
  @IsString()
  provider!: string;

  @ApiPropertyOptional({ example: 'gpt-4o', description: 'Model identifier (legacy single-model field)' })
  @IsOptional()
  @IsString()
  model?: string;

  @ApiPropertyOptional({ example: 'gpt-4o-mini', description: 'Simple/fast model identifier' })
  @IsOptional()
  @IsString()
  simpleModel?: string;

  @ApiPropertyOptional({ example: 'gpt-4o', description: 'Large/powerful model identifier' })
  @IsOptional()
  @IsString()
  largeModel?: string;

  @ApiPropertyOptional({
    example: '****abcd',
    description: 'API key (masked in responses, send full key to update)',
  })
  @IsOptional()
  @IsString()
  apiKey?: string;

  @ApiPropertyOptional({ example: 'https://api.openai.com/v1', description: 'Provider base URL' })
  @IsOptional()
  @IsString()
  baseUrl?: string;

  @ApiPropertyOptional({ example: 0.3, description: 'Sampling temperature (0.0–2.0)', minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @ApiPropertyOptional({ example: 4096, description: 'Maximum tokens in the response' })
  @IsOptional()
  @IsNumber()
  maxTokens?: number;
}

export class TaskTuningDto {
  @ApiPropertyOptional({ example: 0.3, description: 'Sampling temperature (0.0–1.0)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @ApiPropertyOptional({ example: 4096, description: 'Maximum tokens' })
  @IsOptional()
  @IsNumber()
  maxTokens?: number;

  @ApiPropertyOptional({ example: 15000, description: 'Timeout in milliseconds' })
  @IsOptional()
  @IsNumber()
  timeoutMs?: number;
}

export class UpdateLlmSettingsDto {
  @ApiPropertyOptional({ type: LlmProviderConfigDto, description: 'Primary LLM provider configuration' })
  @IsOptional()
  @ValidateNested()
  @Type(() => LlmProviderConfigDto)
  primary?: LlmProviderConfigDto;

  @ApiPropertyOptional({ type: LlmProviderConfigDto, description: 'Fallback LLM provider configuration' })
  @IsOptional()
  @ValidateNested()
  @Type(() => LlmProviderConfigDto)
  fallback?: LlmProviderConfigDto;

  @ApiPropertyOptional({ example: true, description: 'Whether fallback routing is enabled' })
  @IsOptional()
  @IsBoolean()
  fallbackEnabled?: boolean;

  @ApiPropertyOptional({ example: 3, description: 'Number of retries before falling back' })
  @IsOptional()
  @IsNumber()
  maxRetries?: number;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Parsing task tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  parsing?: TaskTuningDto;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Generation task tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  generation?: TaskTuningDto;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Chatbot task tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  chatbot?: TaskTuningDto;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Intent task tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  intent?: TaskTuningDto;
}

export class LlmSettingsResponseDto extends UpdateLlmSettingsDto {
  @ApiProperty({ type: LlmProviderConfigDto, description: 'Primary LLM provider (API key masked)' })
  primary!: LlmProviderConfigDto;

  @ApiProperty({ type: LlmProviderConfigDto, description: 'Fallback LLM provider (API key masked)' })
  fallback!: LlmProviderConfigDto;
}

// ─── Test Connection ─────────────────────────────────────────

const VALID_PROVIDERS = ['openai', 'groq', 'testleaf', 'gemini', 'anthropic'];

export class TestLlmConnectionDto {
  @ApiProperty({ example: 'openai', description: 'Provider to test (openai, groq, testleaf, gemini, anthropic)' })
  @IsString()
  @IsIn(VALID_PROVIDERS)
  provider!: string;

  @ApiProperty({ example: 'sk-...', description: 'API key to validate' })
  @IsString()
  apiKey!: string;
}

export class TestLlmConnectionResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'Connected successfully', description: 'Human-readable status message' })
  message!: string;
}

// ─── Budget Allocation ──────────────────────────────────────────

export class BudgetAllocationDto {
  @ApiPropertyOptional({ example: 40, description: 'Generation allocation percentage' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  generation?: number;

  @ApiPropertyOptional({ example: 40, description: 'Chatbot allocation percentage' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  chatbot?: number;

  @ApiPropertyOptional({ example: 20, description: 'Parsing allocation percentage' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  parsing?: number;
}

// ─── Budget Settings ─────────────────────────────────────────

export class UpdateBudgetSettingsDto {
  @ApiPropertyOptional({ example: 25, description: 'Monthly budget limit in EUR' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyBudgetEur?: number;

  @ApiPropertyOptional({ example: 80, description: 'Alert threshold percentage (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  alertThresholdPercent?: number;

  @ApiPropertyOptional({ type: BudgetAllocationDto, description: 'Budget allocation percentages across action types' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BudgetAllocationDto)
  allocation?: BudgetAllocationDto;
}

export class BudgetSettingsResponseDto extends UpdateBudgetSettingsDto {
  @ApiProperty({ example: 25 })
  monthlyBudgetEur!: number;

  @ApiProperty({ example: 80 })
  alertThresholdPercent!: number;

  @ApiProperty({ type: BudgetAllocationDto })
  allocation!: BudgetAllocationDto;
}

export class BudgetUsageResponseDto {
  @ApiProperty({ example: 42.50, description: 'Total cost spent this month' })
  totalCost!: number;

  @ApiProperty({ example: 100, description: 'Monthly budget limit' })
  limit!: number;

  @ApiProperty({ example: 42.5, description: 'Percentage of budget consumed' })
  percentage!: number;

  @ApiProperty({ example: 'EUR' })
  currency!: string;

  @ApiProperty({ example: '2026-04', description: 'Budget period (YYYY-MM)' })
  period!: string;
}

export class ActionTypeBreakdownDto {
  @ApiProperty({ example: 25.50, description: 'Cost in EUR for this action type' })
  cost!: number;

  @ApiProperty({ example: 55.2, description: 'Percentage of total spend' })
  percent!: number;
}

export class DetailedBudgetUsageResponseDto extends BudgetUsageResponseDto {
  @ApiProperty({
    example: {
      generation: { cost: 25.50, percent: 60 },
      chatbot: { cost: 12.50, percent: 30 },
      parsing: { cost: 4.00, percent: 10 },
      intent: { cost: 0, percent: 0 },
    },
    description: 'Cost breakdown by action type',
  })
  breakdown!: Record<string, ActionTypeBreakdownDto>;
}

// ─── Feature Flags ───────────────────────────────────────────

export class FeatureFlagsSettingsDto {
  @ApiProperty({
    description: 'Feature flags map keyed by feature flag key',
    type: 'object',
    additionalProperties: true,
  })
  @IsObject()
  flags!: Record<string, any>;

  @ApiPropertyOptional({
    description: 'ISO timestamp of last update',
    example: '2026-04-19T18:00:00.000Z',
  })
  @IsOptional()
  @IsString()
  lastUpdated?: string;
}
