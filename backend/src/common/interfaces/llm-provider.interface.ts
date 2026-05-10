import { ZodSchema } from 'zod';

/**
 * LLM Provider Interface
 *
 * Abstraction layer for LLM providers (per backend.md Section 5.1).
 * All LLM providers (OpenAI, Groq, future on-prem models) must
 * implement this interface, ensuring the rest of the application
 * is provider-agnostic.
 *
 * Stage 1: OpenAI (GPT-4o) + Groq (Llama/Mixtral)
 * Stage 2: + On-prem model adapter
 * Stage 3: + Fine-tuned model adapter
 */

export interface LLMOptions {
  model?: string;
  maxTokens: number;
  temperature: number;
  responseFormat?: 'json' | 'text';
  systemPrompt: string;
  retryCount?: number;
  timeoutMs?: number;
}

export interface LLMResponse {
  content: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
  };
  isCached?: boolean;
  model: string;
  latencyMs: number;
  provider: string;
  costEuro?: number;
  traceId?: string;
}

export interface ModelInfo {
  provider: string;
  model: string;
  maxContextTokens: number;
  costPerInputToken: number;
  costPerOutputToken: number;
}

export interface ParsedResponse<T = any> {
  data: T;
  raw: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
  };
  isCached?: boolean;
  costEuro?: number;
  traceId?: string;
}

export interface ILLMProvider {
  /** Provider name (e.g., 'openai', 'groq') */
  readonly name: string;

  /** Generate text completion */
  generate(prompt: string, options: LLMOptions): Promise<LLMResponse>;

  /** Generate and parse structured output against a Zod schema */
  parse<T>(content: string, schema: ZodSchema<T>, options: LLMOptions): Promise<ParsedResponse<T>>;

  /** Estimate token count for a given text */
  estimateTokens(text: string): number;

  /** Get model configuration info */
  getModelInfo(): ModelInfo;

  /** Check if the provider API is reachable */
  healthCheck(): Promise<boolean>;

  /** Swap the API key and reinitialize the underlying client if the key has changed */
  updateApiKey(key: string): void;
}
