export type LlmProvider = 'openai' | 'groq' | 'testleaf' | 'gemini' | 'anthropic';
export type LlmActionType = 'parsing' | 'generation' | 'chatbot_query' | 'chatbot_action' | 'chatbot_jira' | 'intent';
export type LlmCallStatus = 'success' | 'failed' | 'timeout';
export type RelatedEntityType = 'ticket' | 'test_case' | 'chat_session';

export interface TokenUsageDto {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  provider: LlmProvider;
  model: string;
  actionType: LlmActionType;
  inputTokens: number;
  outputTokens: number;
  costEuro: number;
  latencyMs: number;
  status: LlmCallStatus;
  relatedEntityType?: RelatedEntityType | null;
  relatedEntityId?: string | null;
  cachedInputTokens: number;
  isCached: boolean;
  createdAt: Date | string;
}

export interface ActionTypeBreakdownSummary {
  cost: number;
  totalTokens: number;
  calls: number;
}

export interface ProviderBreakdownSummary {
  cost: number;
  totalTokens: number;
  calls: number;
}

export interface DailyCostEntry {
  date: string;
  cost: number;
  totalTokens: number;
  calls: number;
}

export interface TokenUsageSummaryDto {
  totalCost: number;
  totalTokens: number;
  totalCalls: number;
  avgLatencyMs: number;
  totalTokensSaved: number;
  cacheHitRate: number;
  byActionType: Record<string, ActionTypeBreakdownSummary>;
  byProvider: Record<string, ProviderBreakdownSummary>;
  dailyCost: DailyCostEntry[];
}

export interface PaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedTokenUsageResponseDto {
  data: TokenUsageDto[];
  pagination: PaginationMetadata;
}
