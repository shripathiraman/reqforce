import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import * as crypto from 'crypto';
import { LLMResponse } from '../../../common/interfaces/llm-provider.interface';

@Injectable()
export class LlmCacheService {
  private readonly logger = new Logger(LlmCacheService.name);
  private readonly redis: Redis | null = null;

  constructor(private readonly configService: ConfigService) {
    try {
      this.redis = new Redis({
        host: this.configService.get<string>('redis.host', 'localhost'),
        port: this.configService.get<number>('redis.port', 6379),
        password: this.configService.get<string>('redis.password', ''),
        keyPrefix: 'llm-cache:',
        lazyConnect: true,
      });
      this.logger.log('LLM Cache client initialized (Redis)');
    } catch (error: any) {
      this.logger.error(`Failed to initialize Redis for LLM Cache: ${error.message}`);
    }
  }

  /**
   * Get a cached LLM response. Pass cacheEnabled from DB settings at call time.
   */
  async get(prompt: string, options: any, cacheEnabled: boolean): Promise<LLMResponse | null> {
    if (!cacheEnabled || !this.redis) return null;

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
   * Set an LLM response in the cache. Pass cacheEnabled and ttlMs from DB settings at call time.
   */
  async set(prompt: string, options: any, response: LLMResponse, cacheEnabled: boolean, ttlMs: number): Promise<void> {
    if (!cacheEnabled || !this.redis) return;

    try {
      const key = this.generateKey(prompt, options);
      await this.redis.set(key, JSON.stringify(response), 'PX', ttlMs);
      this.logger.debug(`Cached response for key: ${key}`);
    } catch (error: any) {
      this.logger.warn(`Failed to set in LLM cache: ${error.message}`);
    }
  }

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
