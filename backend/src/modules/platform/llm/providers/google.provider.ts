import { Injectable, Inject } from '@nestjs/common';
import OpenAI from 'openai';
import { BaseLlmProvider } from './base-llm.provider';
import {
  LLMOptions,
  LLMResponse,
  ModelInfo,
} from '../../../../common/interfaces/llm-provider.interface';

// Google AI Studio exposes an OpenAI-compatible endpoint — no extra package needed.
const GOOGLE_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';

@Injectable()
export class GoogleProvider extends BaseLlmProvider {
  readonly name = 'google';
  private client: OpenAI;

  // Gemini 1.5 Flash pricing (Standard Tier)
  private readonly COST_PER_INPUT_TOKEN = 0.0000001; // $0.10/1M tokens
  private readonly COST_PER_OUTPUT_TOKEN = 0.0000004; // $0.40/1M tokens

  constructor(
    @Inject('GOOGLE_API_KEY') private apiKey: string,
  ) {
    super('Google');

    this.client = new OpenAI({
      apiKey: this.apiKey,
      baseURL: GOOGLE_BASE_URL,
    });
  }

  updateApiKey(key: string): void {
    if (key && key !== this.apiKey) {
      this.apiKey = key;
      this.client = new OpenAI({ apiKey: key, baseURL: GOOGLE_BASE_URL });
    }
  }

  async generate(prompt: string, options: LLMOptions): Promise<LLMResponse> {
    const startTime = Date.now();

    try {
      const response = await this.client.chat.completions.create({
        model: options.model || 'gemini-2.0-flash',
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
        message: `Google call completed`,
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
        message: `Google call failed`,
        error: error.message,
        latencyMs,
        status: error.status,
      });
      throw error;
    }
  }

  estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  getModelInfo(): ModelInfo {
    return {
      provider: this.name,
      model: 'gemini-2.0-flash',
      maxContextTokens: 1048576,
      costPerInputToken: this.COST_PER_INPUT_TOKEN,
      costPerOutputToken: this.COST_PER_OUTPUT_TOKEN,
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      // Some Google AI Studio deployments do not expose /models reliably.
      // Use a minimal chat completion as a real endpoint preflight.
      await this.client.chat.completions.create({
        model: 'gemini-2.0-flash',
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
        temperature: 0,
      });
      return true;
    } catch (error: any) {
      // 429 (Too Many Requests) means the connection and key are valid,
      // just the quota is temporarily full. We treat this as healthy.
      if (error.status === 429 || error.message?.includes('429')) {
        this.logger.log('Google health check: connected but rate-limited');
        return true;
      }
      this.logger.warn(`Google health check failed: ${error.message}`);
      return false;
    }
  }
}
