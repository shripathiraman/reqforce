import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import * as crypto from 'crypto';
import { LLMResponse } from '../common/interfaces/llm-provider.interface';

@Injectable()
export class LlmCacheService {
  private readonly logger = new Logger(LlmCacheService.name);
  private readonly redis: Redis | null = null;
  private readonly enabled: boolean;
  private readonly ttlMs: number;

  constructor(private readonly configService: ConfigService) {
    this.enabled = this.configService.get<boolean>('LLM_CACHE_ENABLED', false);
    this.ttlMs = this.configService.get<number>('LLM_CACHE_TTL_MS', 24 * 60 * 60 * 1000);

    if (this.enabled) {
      try {
        this.redis = new Redis({
          host: this.configService.get<string>('redis.host', 'localhost'),
          port: this.configService.get<number>('redis.port', 6379),
          password: this.configService.get<string>('redis.password', ''),
          keyPrefix: 'llm-cache:',
        });
        this.logger.log('LLM Cache initialized (Redis)');
      } catch (error: any) {
        this.logger.error(`Failed to initialize Redis for LLM Cache: ${error.message}`);
        this.enabled = false;
      }
    } else {
      this.logger.log('LLM Cache is disabled');
    }
  }

  /**
   * Get a cached LLM response.
   */
  async get(prompt: string, options: any): Promise<LLMResponse | null> {
    if (!this.enabled || !this.redis) return null;

    try {
      const key = this.generateKey(prompt, options);
      const cached = await this.redis.get(key);
      if (cached) {
        this.logger.debug(`Cache hit for key: ${key}`);
        return JSON.parse(cached);
      }
    } catch (error: any) {
      this.logger.warn(`Failed to get from LLM cache: ${error.message}`);
    }
    return null;
  }

  /**
   * Set an LLM response in the cache.
   */
  async set(prompt: string, options: any, response: LLMResponse): Promise<void> {
    if (!this.enabled || !this.redis) return;

    try {
      const key = this.generateKey(prompt, options);
      await this.redis.set(
        key,
        JSON.stringify(response),
        'PX',
        this.ttlMs,
      );
      this.logger.debug(`Cached response for key: ${key}`);
    } catch (error: any) {
      this.logger.warn(`Failed to set in LLM cache: ${error.message}`);
    }
  }

  /**
   * Generate a unique key based on prompt and relevant options.
   */
  private generateKey(prompt: string, options: any): string {
    const relevantOptions = {
      model: options.model,
      systemPrompt: options.systemPrompt,
      temperature: options.temperature,
      maxTokens: options.maxTokens,
      responseFormat: options.responseFormat,
    };
    
    const input = JSON.stringify({ prompt, ...relevantOptions });
    return crypto.createHash('sha256').update(input).digest('hex');
  }
}
