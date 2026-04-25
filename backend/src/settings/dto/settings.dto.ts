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

// ─── Constants ───────────────────────────────────────────────

export const VALID_PROVIDERS = ['openai', 'groq', 'testleaf', 'gemini', 'anthropic'] as const;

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

// ─── Workflow Tuning ─────────────────────────────────────────

export class WorkflowTuningDto {
  @ApiPropertyOptional({ example: 0.3, description: 'Sampling temperature (0.0–2.0)' })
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

  @ApiPropertyOptional({ example: 1.0, description: 'Top P nucleus sampling (0.0–1.0)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  topP?: number;

  @ApiPropertyOptional({ example: 0, description: 'Frequency penalty (-2.0 to 2.0)' })
  @IsOptional()
  @IsNumber()
  @Min(-2)
  @Max(2)
  frequencyPenalty?: number;

  @ApiPropertyOptional({ example: 0, description: 'Presence penalty (-2.0 to 2.0)' })
  @IsOptional()
  @IsNumber()
  @Min(-2)
  @Max(2)
  presencePenalty?: number;

  @ApiPropertyOptional({ example: 'json', description: 'Response mode: text | json | schema' })
  @IsOptional()
  @IsString()
  @IsIn(['text', 'json', 'schema'])
  responseMode?: string;

  @ApiPropertyOptional({ example: false, description: 'Enable streaming responses' })
  @IsOptional()
  @IsBoolean()
  streaming?: boolean;

  @ApiPropertyOptional({ example: 2, description: 'Number of retries' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  retryCount?: number;

  @ApiPropertyOptional({ example: 0.05, description: 'Budget ceiling per call in USD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetCeilingUsd?: number;

  @ApiPropertyOptional({ example: true, description: 'Enable logging/tracing' })
  @IsOptional()
  @IsBoolean()
  loggingEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Per-workflow primary provider override (null = use global)', enum: VALID_PROVIDERS })
  @IsOptional()
  @IsIn(VALID_PROVIDERS)
  primaryProvider?: string | null;

  @ApiPropertyOptional({ description: 'Per-workflow primary model override (null = use global)' })
  @IsOptional()
  @IsString()
  primaryModel?: string | null;

  @ApiPropertyOptional({ description: 'Per-workflow fallback provider override (null = use global)', enum: VALID_PROVIDERS })
  @IsOptional()
  @IsIn(VALID_PROVIDERS)
  fallbackProvider?: string | null;

  @ApiPropertyOptional({ description: 'Per-workflow fallback model override (null = use global)' })
  @IsOptional()
  @IsString()
  fallbackModel?: string | null;
}

// Legacy compat alias
export class TaskTuningDto {
  @ApiPropertyOptional({ example: 0.3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @ApiPropertyOptional({ example: 4096 })
  @IsOptional()
  @IsNumber()
  maxTokens?: number;

  @ApiPropertyOptional({ example: 15000 })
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

  // ── Workflow tuning (new) ──────────────────────────────────
  @ApiPropertyOptional({ type: WorkflowTuningDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTuningDto)
  requirementParsing?: WorkflowTuningDto;

  @ApiPropertyOptional({ type: WorkflowTuningDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTuningDto)
  requirementScoring?: WorkflowTuningDto;

  @ApiPropertyOptional({ type: WorkflowTuningDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTuningDto)
  testCaseGeneration?: WorkflowTuningDto;

  @ApiPropertyOptional({ type: WorkflowTuningDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTuningDto)
  deepevalEvaluation?: WorkflowTuningDto;

  @ApiPropertyOptional({ type: WorkflowTuningDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTuningDto)
  smartHelper?: WorkflowTuningDto;

  @ApiPropertyOptional({ type: WorkflowTuningDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTuningDto)
  intentClassification?: WorkflowTuningDto;

  // ── Legacy task tuning (backward compat) ────────────────────
  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Legacy parsing tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  parsing?: TaskTuningDto;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Legacy generation tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  generation?: TaskTuningDto;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Legacy chatbot tuning' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskTuningDto)
  chatbot?: TaskTuningDto;

  @ApiPropertyOptional({ type: TaskTuningDto, description: 'Legacy intent tuning' })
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

const VALID_WORKFLOWS = [
  'requirementParsing',
  'requirementScoring',
  'testCaseGeneration',
  'deepevalEvaluation',
  'smartHelper',
  'intentClassification',
];

export class TestWorkflowConnectivityDto {
  @ApiProperty({ example: 'requirementParsing', description: 'Workflow key to test connectivity for' })
  @IsString()
  @IsIn(VALID_WORKFLOWS)
  workflow!: string;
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

// ─── Jira Workspace Config ────────────────────────────────────

export class UpdateJiraWorkspaceConfigDto {
  @ApiPropertyOptional({ example: 'https://your-org.atlassian.net' })
  @IsOptional()
  @IsString()
  jiraBaseUrl?: string;

  @ApiPropertyOptional({ example: 'service-account@company.com' })
  @IsOptional()
  @IsString()
  serviceAccountEmail?: string;

  @ApiPropertyOptional({ example: 'ATATT3xFfGF...' })
  @IsOptional()
  @IsString()
  serviceAccountToken?: string;
}

export class JiraWorkspaceConfigResponseDto {
  @ApiProperty({ example: 'https://your-org.atlassian.net' })
  jiraBaseUrl!: string;

  @ApiProperty({ example: 'service-account@company.com' })
  serviceAccountEmail!: string;

  @ApiProperty({ description: 'Masked API token (last 4 chars visible)' })
  serviceAccountToken!: string;

  @ApiProperty({ description: 'Whether a service account is fully configured' })
  isConfigured!: boolean;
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
