import { Injectable, Inject } from '@nestjs/common';
import OpenAI from 'openai';
import { BaseLlmProvider } from './base-llm.provider';
import {
  LLMOptions,
  LLMResponse,
  ModelInfo,
} from '../../../../common/interfaces/llm-provider.interface';

/**
 * OpenAI LLM Provider
 *
 * Implements ILLMProvider for OpenAI GPT models (per backend.md Section 5.2).
 *
 * The API key is injected via the 'OPENAI_API_KEY' token from the LlmModule,
 * which resolves it from the primary/fallback config at startup.
 */
@Injectable()
export class OpenAIProvider extends BaseLlmProvider {
  readonly name = 'openai';
  private client: OpenAI;

  // GPT-4o pricing (per token, in EUR — approximate)
  private readonly COST_PER_INPUT_TOKEN = 0.0000025; // ~$2.50/1M tokens
  private readonly COST_PER_OUTPUT_TOKEN = 0.00001; // ~$10/1M tokens

  constructor(
    @Inject('OPENAI_API_KEY') private apiKey: string,
  ) {
    super('OpenAI');

    this.client = new OpenAI({
      apiKey: this.apiKey,
    });
  }

  updateApiKey(key: string): void {
    if (key && key !== this.apiKey) {
      this.apiKey = key;
      this.client = new OpenAI({ apiKey: key });
    }
  }

  /**
   * Generate a completion using OpenAI.
   */
  async generate(prompt: string, options: LLMOptions): Promise<LLMResponse> {
    const startTime = Date.now();

    try {
      const response = await this.client.chat.completions.create({
        model: options.model || 'gpt-4o',
        messages: [
          { role: 'system', content: options.systemPrompt },
          { role: 'user', content: prompt },
        ],
        max_completion_tokens: options.maxTokens,
        temperature: options.temperature,
        response_format: options.responseFormat === 'json'
          ? { type: 'json_object' }
          : undefined,
      });

      const latencyMs = Date.now() - startTime;
      const usage = response.usage;
      const cachedInputTokens = (usage as any)?.prompt_tokens_details?.cached_tokens || 0;
      const content = response.choices[0]?.message?.content || '';

      this.logger.log({
        message: `OpenAI call completed`,
        model: options.model,
        inputTokens: usage?.prompt_tokens || 0,
        outputTokens: usage?.completion_tokens || 0,
        latencyMs,
      });

      return {
        content,
        usage: {
          inputTokens: usage?.prompt_tokens || 0,
          outputTokens: usage?.completion_tokens || 0,
          cachedInputTokens,
        },
        model: response.model,
        latencyMs,
        provider: this.name,
      };
    } catch (error: any) {
      const latencyMs = Date.now() - startTime;
      this.logger.error({
        message: `OpenAI call failed`,
        error: error.message,
        latencyMs,
        status: error.status,
      });
      throw error;
    }
  }

  /**
   * Estimate token count for a given text.
   * Uses a rough approximation (4 chars per token for English text).
   * In production, use the `tiktoken` library for exact counts.
   */
  estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  getModelInfo(): ModelInfo {
    return {
      provider: this.name,
      model: 'openai-model',
      maxContextTokens: 128000,
      costPerInputToken: this.COST_PER_INPUT_TOKEN,
      costPerOutputToken: this.COST_PER_OUTPUT_TOKEN,
    };
  }

  /**
   * Check if OpenAI API is reachable.
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.models.list();
      return true;
    } catch {
      this.logger.warn('OpenAI health check failed');
      return false;
    }
  }
}
