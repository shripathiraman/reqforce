import { Injectable, Inject, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Groq from 'groq-sdk';
import { BaseLlmProvider } from './base-llm.provider';
import {
  LLMOptions,
  LLMResponse,
  ModelInfo,
} from '../../../../common/interfaces/llm-provider.interface';

/**
 * Groq LLM Provider
 *
 * Implements ILLMProvider for Groq (Llama/Mixtral) per backend.md Section 5.2.
 *
 * The API key is injected via the 'GROQ_API_KEY' token from the LlmModule,
 * which resolves it from the primary/fallback config at startup.
 */
@Injectable()
export class GroqProvider extends BaseLlmProvider {
  readonly name = 'groq';
  private client: Groq;

  // Groq pricing (per token, in EUR — approximate)
  private readonly COST_PER_INPUT_TOKEN = 0.00000059; // ~$0.59/1M tokens
  private readonly COST_PER_OUTPUT_TOKEN = 0.00000079; // ~$0.79/1M tokens

  constructor(
    @Inject('GROQ_API_KEY') private apiKey: string,
  ) {
    super('Groq');

    this.client = new Groq({
      apiKey: this.apiKey,
    });
  }

  updateApiKey(key: string): void {
    if (key && key !== this.apiKey) {
      this.apiKey = key;
      this.client = new Groq({ apiKey: key });
    }
  }

  /**
   * Generate a completion using Groq.
   */
  async generate(prompt: string, options: LLMOptions): Promise<LLMResponse> {
    const startTime = Date.now();

    try {
      const response = await this.client.chat.completions.create({
        model: options.model || 'llama-3.1-8b-instant',
        messages: [
          { role: 'system', content: options.systemPrompt },
          { role: 'user', content: prompt },
        ],
        max_tokens: options.maxTokens,
        temperature: options.temperature,
        response_format: options.responseFormat === 'json'
          ? { type: 'json_object' }
          : undefined,
      });

      const latencyMs = Date.now() - startTime;
      const usage = response.usage;
      const content = response.choices[0]?.message?.content || '';

      this.logger.log({
        message: `Groq call completed`,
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
        },
        model: response.model,
        latencyMs,
        provider: this.name,
      };
    } catch (error: any) {
      const latencyMs = Date.now() - startTime;
      this.logger.error({
        message: `Groq call failed`,
        error: error.message,
        latencyMs,
        status: error.status,
      });
      throw error;
    }
  }

  /**
   * Estimate token count for a given text.
   */
  estimateTokens(text: string): number {
    // Rough approximation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  getModelInfo(): ModelInfo {
    return {
      provider: this.name,
      model: 'groq-model',
      maxContextTokens: 131072,
      costPerInputToken: this.COST_PER_INPUT_TOKEN,
      costPerOutputToken: this.COST_PER_OUTPUT_TOKEN,
    };
  }

  /**
   * Check if Groq API is reachable.
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.models.list();
      return true;
    } catch {
      this.logger.warn('Groq health check failed');
      return false;
    }
  }
}
