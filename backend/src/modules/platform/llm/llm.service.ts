import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { OpenAIProvider } from './providers/openai.provider';
import { GroqProvider } from './providers/groq.provider';
import { GoogleProvider } from './providers/google.provider';
import { TokenTrackerService, TokenUsageRecord } from './token-tracker.service';
import { BudgetManagerService, BudgetCheckResult } from './budget-manager.service';
import {
  ILLMProvider,
  LLMOptions,
  LLMResponse,
} from '../../../common/interfaces/llm-provider.interface';
import {
  LlmProvider,
  LlmActionType,
  LlmCallStatus,
  RelatedEntityType,
} from './entities/token-usage.entity';
import { User } from '../../../modules/identity/users/entities/user.entity';
import { ZodSchema } from 'zod';
import { SettingsService } from '../settings/settings.service';
import { Inject, forwardRef } from '@nestjs/common';
import { LlmCacheService } from './llm-cache.service';
import { LangfuseService } from '../../../infrastructure/langfuse/langfuse.service';

/**
 * Simple concurrency limiter to prevent flooding LLM providers.
 */
class ConcurrencyLimiter {
  private activeCount = 0;
  private queue: (() => void)[] = [];

  constructor(private maxConcurrency: number) {}

  updateMaxConcurrency(n: number): void {
    this.maxConcurrency = n;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.activeCount >= this.maxConcurrency) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.activeCount++;
    try {
      return await fn();
    } finally {
      this.activeCount--;
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        next?.();
      }
    }
  }
}

/**
 * Model tier — determines which model to use from the provider config.
 *
 * - 'simple': Lightweight tasks (e.g., parsing requirements)
 * - 'large':  Complex tasks (e.g., test case generation, chatbot, intent classification)
 */
export type ModelTier = 'simple' | 'large';

/**
 * LLM Service — Unified Interface
 *
 * Routes LLM calls to the correct provider, handles budget checks,
 * retries with exponential backoff, provider fallback, and token tracking
 * (per backend.md Section 5).
 *
 * Provider-Agnostic Architecture:
 *   - PRIMARY_PROVIDER / FALLBACK_PROVIDER set in .env
 *   - Each provider has SIMPLE and LARGE model tiers
 *   - Callers specify a ModelTier, never a provider name
 *   - Fallback is automatic on failure or budget exhaustion
 *
 * Call Flow:
 *   1. Resolve model from tier + primary provider config
 *   2. Check budget → insufficient? → fallback or reject
 *   3. Call primary provider (with timeout)
 *      → Success? → validate response → return
 *      → Timeout/Error? → retry (max 2, exponential backoff)
 *      → All retries failed? → try fallback provider with equivalent tier
 *   4. Log token usage regardless of success/failure
 */
export interface LlmCallOptions {
  userId: string;
  userRole: string;
  actionType: LlmActionType;
  relatedEntityType?: RelatedEntityType;
  relatedEntityId?: string;
  /** Optional: tie this LLM call into an existing Langfuse trace created by the caller. */
  langfuseTraceId?: string;
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly providers: Map<string, ILLMProvider> = new Map();
  private readonly healthCache: Map<string, { status: boolean; timestamp: number }> = new Map();
  private readonly HEALTH_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
  private userKeyColumnsEnsured = false;
  private readonly limiter: ConcurrencyLimiter;

  // Accept common aliases used in UI/env settings.
  private readonly providerAliases: Record<string, string> = {
    gemini: 'google',
  };

  /** Resolved names (moved to dynamic getters) */

  constructor(
    private readonly configService: ConfigService,
    private readonly openaiProvider: OpenAIProvider,
    private readonly groqProvider: GroqProvider,
    private readonly googleProvider: GoogleProvider,
    private readonly tokenTracker: TokenTrackerService,
    private readonly budgetManager: BudgetManagerService,
    private readonly llmCache: LlmCacheService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Inject(forwardRef(() => SettingsService))
    private readonly settingsService: SettingsService,
    private readonly langfuse: LangfuseService,
  ) {
    this.providers.set('openai', openaiProvider);
    this.providers.set('groq', groqProvider);
    this.providers.set('google', googleProvider);

    this.limiter = new ConcurrencyLimiter(5);

    this.logger.log('LLM service initialized (dynamic routing enabled, concurrency from DB settings)');
  }

  /**
   * Resolve the model name for a given tier and role (primary/fallback).
   */
  private async resolveModel(tier: ModelTier, role: 'primary' | 'fallback'): Promise<string> {
    const settings = await this.settingsService.getLlmSettings();
    if (role === 'primary') {
      return tier === 'simple' ? settings.primary.simpleModel : settings.primary.largeModel;
    }
    return tier === 'simple' ? settings.fallback.simpleModel : settings.fallback.largeModel;
  }

  /**
   * Resolve the provider name for a given role.
   */
  private async resolveProviderName(role: 'primary' | 'fallback'): Promise<string> {
    const settings = await this.settingsService.getLlmSettings();
    return role === 'primary' ? settings.primary.provider : settings.fallback.provider;
  }

  /**
   * Generate text using the primary provider with full budget/retry/fallback logic.
   *
   * @param prompt      The prompt to send to the LLM
   * @param options     LLM options (model is optional; resolved from tier if omitted)
   * @param callOptions Metadata for token tracking
   * @param modelTier   'simple' or 'large' — determines which model to use
   */
  async generate(
    prompt: string,
    options: LLMOptions,
    callOptions: LlmCallOptions,
    modelTier: ModelTier = 'large',
  ): Promise<LLMResponse> {
    // Fetch settings once for this call — used for concurrency, cache, retry config
    const llmSettings = await this.settingsService.getLlmSettings();
    this.limiter.updateMaxConcurrency((llmSettings as any).maxConcurrency ?? 5);
    const cacheEnabled: boolean = (llmSettings as any).cacheEnabled ?? false;
    const cacheTtlMs: number = (llmSettings as any).cacheTtlMs ?? 86400000;

    // 1. Resolve model for primary provider (unless caller explicitly provided one)
    const resolvedModel = options.model || (await this.resolveModel(modelTier, 'primary'));
    const resolvedOptions = { ...options, model: resolvedModel };

    // 0. Check cache
    const cachedResponse = await this.llmCache.get(prompt, resolvedOptions, cacheEnabled);
    if (cachedResponse) {
      const response = { ...cachedResponse, isCached: true };
      await this.recordUsage(callOptions, response, LlmCallStatus.SUCCESS);
      return response;
    }

    const primaryProviderName = await this.resolveProviderName('primary');
    const provider = this.getProvider(primaryProviderName);
    const estimatedTokens = provider.estimateTokens(prompt) + resolvedOptions.maxTokens;
    const modelInfo = provider.getModelInfo();
    const estimatedCost =
      provider.estimateTokens(prompt) * modelInfo.costPerInputToken +
      resolvedOptions.maxTokens * modelInfo.costPerOutputToken;

    const purposeMap: Record<string, 'generation' | 'chatbot' | 'parsing'> = {
      [LlmActionType.PARSING]: 'parsing',
      [LlmActionType.REQUIREMENT_SCORING]: 'parsing',
      [LlmActionType.GENERATION]: 'generation',
      [LlmActionType.TEST_CASE_EVALUATION]: 'generation',
      [LlmActionType.COVERAGE_ANALYSIS]: 'generation',
      [LlmActionType.CHATBOT_QUERY]: 'chatbot',
      [LlmActionType.CHATBOT_ACTION]: 'chatbot',
      [LlmActionType.CHATBOT_JIRA]: 'chatbot',
    };

    const budgetCheck = await this.budgetManager.checkBudget(
      callOptions.userId,
      callOptions.userRole,
      purposeMap[callOptions.actionType] || 'generation',
      estimatedCost,
    );

    if (!budgetCheck.allowed) {
      throw new Error(`Budget exceeded: ${budgetCheck.reason}`);
    }

    // 2. Determine active provider and model (fallback if budget signals it)
    let activeProviderName = primaryProviderName;
    let activeModel = resolvedModel;

    if (budgetCheck.shouldFallback) {
      const fallbackProviderName = await this.resolveProviderName('fallback');
      this.logger.warn(`Falling back to ${fallbackProviderName} due to budget exhaustion`);
      activeProviderName = fallbackProviderName;
      activeModel = await this.resolveModel(modelTier, 'fallback');
    }

    const activeOptions = { ...resolvedOptions, model: activeModel };

    // 2b. Preflight provider health before generation to avoid expensive retry loops.
    const activeRole: 'primary' | 'fallback' =
      activeProviderName === primaryProviderName ? 'primary' : 'fallback';
    const activeHealthy = await this.checkProviderHealth(activeProviderName, activeRole, callOptions.userId);

    if (!activeHealthy) {
      const fallbackProviderName = await this.resolveProviderName('fallback');

      // If primary is unhealthy, attempt immediate switch to healthy fallback.
      if (activeRole === 'primary' && fallbackProviderName !== activeProviderName) {
        const fallbackHealthy = await this.checkProviderHealth(
          fallbackProviderName,
          'fallback',
          callOptions.userId,
        );

        if (fallbackHealthy) {
          this.logger.warn(
            `Primary provider ${activeProviderName} is unhealthy; switching to fallback ${fallbackProviderName}`,
          );
          activeProviderName = fallbackProviderName;
          activeModel = await this.resolveModel(modelTier, 'fallback');
        } else {
          throw new Error(
            `LLM providers unavailable: primary '${activeProviderName}' and fallback '${fallbackProviderName}' failed health check`,
          );
        }
      } else {
        throw new Error(`LLM provider '${activeProviderName}' failed health check`);
      }
    }

    const preflightOptions = { ...resolvedOptions, model: activeModel };

    // 3. Call with retry logic
    return this.executeWithRetry(
      activeProviderName,
      primaryProviderName,
      prompt,
      preflightOptions,
      callOptions,
      modelTier,
      cacheEnabled,
      cacheTtlMs,
    );
  }

  /**
   * Internal execution engine with retry and fallback logic.
   */
  private async executeWithRetry(
    activeProviderName: string,
    primaryProviderName: string,
    prompt: string,
    options: LLMOptions,
    callOptions: LlmCallOptions,
    modelTier: ModelTier,
    cacheEnabled: boolean = false,
    cacheTtlMs: number = 86400000,
  ): Promise<LLMResponse> {
    const settings = await this.settingsService.getLlmSettings();
    const retryCount: number = (settings as any).retryCount ?? 2;
    const backoffBase: number = (settings as any).retryBackoffBaseMs ?? 1000;

    let lastError: any = null;

    for (let attempt = 0; attempt <= retryCount; attempt++) {
      try {
        const currentRole: 'primary' | 'fallback' =
          activeProviderName === primaryProviderName ? 'primary' : 'fallback';

        // Wrap the actual provider call with the concurrency limiter
        const response = await this.limiter.run(() =>
          this.callProvider(
            activeProviderName,
            prompt,
            options,
            currentRole,
            callOptions.userId,
          ),
        );

        // 4. Record successful usage
        const cost = this.calculateCost(response);
        response.costEuro = cost;

        await this.llmCache.set(prompt, options, response, cacheEnabled, cacheTtlMs);
        await this.recordUsage(callOptions, response, LlmCallStatus.SUCCESS);

        const traceId = callOptions.langfuseTraceId ?? this.langfuse.trace({
          name: callOptions.actionType,
          userId: callOptions.userId,
          input: prompt,
          output: response.content,
          metadata: {
            relatedEntityType: callOptions.relatedEntityType,
            relatedEntityId: callOptions.relatedEntityId,
          },
        });

        const generationInput = options.systemPrompt
          ? [{ role: 'system', content: options.systemPrompt }, { role: 'user', content: prompt }]
          : prompt;

        this.langfuse.generation({
          name: callOptions.actionType,
          traceId,
          model: response.model,
          input: generationInput,
          output: response.content,
          usage: { input: response.usage.inputTokens, output: response.usage.outputTokens },
          metadata: {
            provider: response.provider,
            latencyMs: response.latencyMs,
            costEuro: response.costEuro,
            isCached: response.isCached ?? false,
            activeProvider: activeProviderName,
          },
        });

        response.traceId = traceId;

        return response;
      } catch (error: any) {
        lastError = error;

        // Record failed attempt
        await this.recordUsage(
          callOptions,
          {
            content: '',
            usage: { inputTokens: 0, outputTokens: 0 },
            model: options.model || 'unknown',
            latencyMs: 0,
            provider: activeProviderName,
          },
          error.message?.includes('timeout') ? LlmCallStatus.TIMEOUT : LlmCallStatus.FAILED,
        );

        if (attempt < retryCount) {
          // If it's a 429, wait even longer
          const isRateLimit = error.status === 429 || error.message?.includes('429') || error.message?.toLowerCase().includes('too many requests');
          let backoffMs = backoffBase * Math.pow(2, attempt); // 1.5s, 3s, 6s
          
          if (isRateLimit) {
            backoffMs *= 2; // Double backoff for rate limits
            this.logger.warn(`Rate limit hit (429) from ${activeProviderName}. Applying aggressive backoff.`);
          }

          this.logger.warn(
            `LLM call failed (attempt ${attempt + 1}/${retryCount + 1}), retrying in ${backoffMs}ms: ${error.message}`,
          );
          await this.sleep(backoffMs);
        }
      }
    }

    // 5. Try fallback provider if primary failed (and we weren't already using fallback)
    if (activeProviderName === primaryProviderName) {
      const fallbackProviderName = await this.resolveProviderName('fallback');
      const fallbackModel = await this.resolveModel(modelTier, 'fallback');

      if (fallbackProviderName === activeProviderName) {
        throw new Error(`LLM call failed after all retries: ${lastError?.message}`);
      }

      this.logger.warn(
        `All retries failed on ${primaryProviderName}, trying ${fallbackProviderName} fallback with model ${fallbackModel}`,
      );

      try {
        const fallbackOptions = { ...options, model: fallbackModel };
        const response = await this.limiter.run(() =>
          this.callProvider(
            fallbackProviderName,
            prompt,
            fallbackOptions,
            'fallback',
            callOptions.userId,
          ),
        );
        const cost = this.calculateCost(response);
        response.costEuro = cost;
        await this.llmCache.set(prompt, fallbackOptions, response, cacheEnabled, cacheTtlMs);
        await this.recordUsage(callOptions, response, LlmCallStatus.SUCCESS);

        const fallbackTraceId = callOptions.langfuseTraceId ?? this.langfuse.trace({
          name: callOptions.actionType,
          userId: callOptions.userId,
          input: prompt,
          output: response.content,
          metadata: {
            relatedEntityType: callOptions.relatedEntityType,
            relatedEntityId: callOptions.relatedEntityId,
          },
        });

        const fallbackInput = options.systemPrompt
          ? [{ role: 'system', content: options.systemPrompt }, { role: 'user', content: prompt }]
          : prompt;

        this.langfuse.generation({
          name: `${callOptions.actionType}_fallback`,
          traceId: fallbackTraceId,
          model: response.model,
          input: fallbackInput,
          output: response.content,
          usage: { input: response.usage.inputTokens, output: response.usage.outputTokens },
          metadata: {
            provider: response.provider,
            latencyMs: response.latencyMs,
            costEuro: response.costEuro,
            isCached: response.isCached ?? false,
            activeProvider: fallbackProviderName,
            fallback: true,
          },
        });

        response.traceId = fallbackTraceId;
        return response;
      } catch (fallbackError: any) {
        this.logger.error(`Fallback to ${fallbackProviderName} also failed: ${fallbackError.message}`);
        await this.recordUsage(
          callOptions,
          {
            content: '',
            usage: { inputTokens: 0, outputTokens: 0 },
            model: fallbackModel,
            latencyMs: 0,
            provider: fallbackProviderName,
          },
          LlmCallStatus.FAILED,
        );
        throw fallbackError;
      }
    }

    throw new Error(
      `LLM call failed after all retries and fallback: ${lastError?.message}`,
    );
  }

  /**
   * Generate and parse structured output validated against a Zod schema.
   *
   * @param prompt          The prompt to send to the LLM
   * @param schema          Zod schema to validate the response against
   * @param options         LLM options (model is optional; resolved from tier if omitted)
   * @param callOptions     Metadata for token tracking
   * @param modelTier       'simple' or 'large' — determines which model to use
   */
  async generateStructured<T>(
    prompt: string,
    schema: ZodSchema<T>,
    options: LLMOptions,
    callOptions: LlmCallOptions,
    modelTier: ModelTier = 'large',
  ): Promise<{ data: T; usage: { inputTokens: number; outputTokens: number; cachedInputTokens?: number }; costEuro: number; isCached?: boolean; traceId?: string }> {
    const llmSettings = await this.settingsService.getLlmSettings();
    this.limiter.updateMaxConcurrency((llmSettings as any).maxConcurrency ?? 5);
    const cacheEnabled: boolean = (llmSettings as any).cacheEnabled ?? false;
    const cacheTtlMs: number = (llmSettings as any).cacheTtlMs ?? 86400000;
    const retryCount: number = (llmSettings as any).retryCount ?? 2;
    const backoffBase: number = (llmSettings as any).retryBackoffBaseMs ?? 1000;

    // Resolve model for primary provider (unless caller explicitly provided one)
    const resolvedModel = options.model || (await this.resolveModel(modelTier, 'primary'));
    const resolvedOptions = { ...options, model: resolvedModel };

    // 0. Check cache
    const cachedResponse = await this.llmCache.get(prompt, resolvedOptions, cacheEnabled);
    if (cachedResponse) {
      // For structured, we need to return the data too.
      // We assume the cache stores the full LLMResponse.
      // If the provider used `parse`, it might have returned ParsedResponse.
      // LlmCacheService should probably store the result of the provider call.
      
      try {
        const data = JSON.parse(cachedResponse.content);
        const result = { 
          data, 
          usage: cachedResponse.usage, 
          costEuro: cachedResponse.costEuro || 0,
          isCached: true
        };
        await this.recordUsage(callOptions, { ...cachedResponse, isCached: true }, LlmCallStatus.SUCCESS);
        return result;
      } catch (e) {
        this.logger.warn('Failed to parse cached response content as JSON');
      }
    }

    const providerName = await this.resolveProviderName('primary');
    let activeProviderName = providerName;
    let activeModel = resolvedModel;
    let lastError: any = null;

    for (let attempt = 0; attempt <= retryCount; attempt++) {
      try {
        const currentRole: 'primary' | 'fallback' = activeProviderName === providerName ? 'primary' : 'fallback';
        await this.syncApiKey(activeProviderName, currentRole, callOptions.userId);
        const provider = this.getProvider(activeProviderName);

        const result = await this.limiter.run(() => 
          provider.parse(prompt, schema, { ...resolvedOptions, model: activeModel })
        );

        // Record usage
        const cost = this.calculateCost({
          content: result.raw,
          usage: result.usage,
          model: activeModel || 'unknown',
          latencyMs: 0,
          provider: activeProviderName,
        });
        result.costEuro = cost;

        await this.llmCache.set(prompt, { ...resolvedOptions, model: activeModel }, {
          content: result.raw,
          usage: result.usage,
          model: activeModel || 'unknown',
          latencyMs: 0,
          provider: activeProviderName,
          costEuro: cost,
        }, cacheEnabled, cacheTtlMs);

        await this.recordUsage(
          callOptions,
          {
            content: result.raw,
            usage: result.usage,
            model: activeModel || 'unknown',
            latencyMs: 0,
            provider: activeProviderName,
            costEuro: cost,
          },
          LlmCallStatus.SUCCESS,
        );

        const traceId = callOptions.langfuseTraceId ?? this.langfuse.trace({
          name: callOptions.actionType,
          userId: callOptions.userId,
          input: prompt,
          output: result.raw,
          metadata: {
            relatedEntityType: callOptions.relatedEntityType,
            relatedEntityId: callOptions.relatedEntityId,
          },
        });

        const structuredInput = options.systemPrompt
          ? [{ role: 'system', content: options.systemPrompt }, { role: 'user', content: prompt }]
          : prompt;

        this.langfuse.generation({
          name: callOptions.actionType,
          traceId,
          model: activeModel || 'unknown',
          input: structuredInput,
          output: result.raw,
          usage: { input: result.usage.inputTokens, output: result.usage.outputTokens },
          metadata: {
            provider: activeProviderName,
            costEuro: cost,
            isCached: false,
          },
        });

        result.traceId = traceId;

        return { data: result.data, usage: result.usage, costEuro: cost, isCached: false, traceId };
      } catch (error: any) {
        lastError = error;
        
        await this.recordUsage(
          callOptions,
          {
            content: '',
            usage: { inputTokens: 0, outputTokens: 0 },
            model: activeModel || 'unknown',
            latencyMs: 0,
            provider: activeProviderName,
          },
          LlmCallStatus.FAILED,
        );

        if (attempt < retryCount) {
          const isRateLimit = error.status === 429 || error.message?.includes('429') || error.message?.toLowerCase().includes('too many requests');
          let backoffMs = backoffBase * Math.pow(2, attempt);
          if (isRateLimit) backoffMs *= 2;

          this.logger.warn(
            `Structured LLM call failed (attempt ${attempt + 1}/${retryCount + 1}), retrying in ${backoffMs}ms: ${error.message}`,
          );
          await this.sleep(backoffMs);
        } else if (activeProviderName === providerName) {
          // All retries failed on primary, try fallback
          const fallbackProviderName = await this.resolveProviderName('fallback');
          if (fallbackProviderName !== providerName) {
            this.logger.warn(`Structured generation exhausted retries on primary, switching to fallback ${fallbackProviderName}`);
            activeProviderName = fallbackProviderName;
            activeModel = await this.resolveModel(modelTier, 'fallback');
            attempt = -1; // Reset attempt counter for fallback provider
          }
        }
      }
    }

    throw new Error(`Structured LLM call failed after all retries and fallback: ${lastError?.message}`);
  }

  /**
   * Get health status for all registered providers.
   * Only performs real health checks on providers currently active as primary or fallback.
   */
  async getProvidersHealth(): Promise<Record<string, boolean>> {
    const health: Record<string, boolean> = {};
    const routing = await this.getProviderRouting();
    const activeProviders = new Set([
      routing.primary.provider,
      routing.fallback.provider,
      this.providerAliases[routing.primary.provider] || routing.primary.provider,
      this.providerAliases[routing.fallback.provider] || routing.fallback.provider,
    ]);

    for (const [name, provider] of this.providers) {
      if (activeProviders.has(name)) {
        // Sync API key for the global role (primary or fallback)
        const role: 'primary' | 'fallback' = (routing.primary.provider === name || this.providerAliases[routing.primary.provider] === name)
          ? 'primary'
          : 'fallback';
        
        await this.syncApiKey(name, role);
        health[name] = await provider.healthCheck();
      } else {
        // Provider is registered but not active in routing; skip health check to avoid log noise
        health[name] = true;
      }
    }
    return health;
  }

  /**
   * Get the resolved provider routing info (for health/debug endpoints).
   */
  async getProviderRouting(): Promise<{
    primary: { provider: string; simpleModel: string; largeModel: string };
    fallback: { provider: string; simpleModel: string; largeModel: string };
  }> {
    const settings = await this.settingsService.getLlmSettings();
    return {
      primary: {
        provider: settings.primary.provider,
        simpleModel: settings.primary.simpleModel,
        largeModel: settings.primary.largeModel,
      },
      fallback: {
        provider: settings.fallback.provider,
        simpleModel: settings.fallback.simpleModel,
        largeModel: settings.fallback.largeModel,
      },
    };
  }

  // ─── Private Helpers ───────────────────────────────────────

  private getProvider(name: string): ILLMProvider {
    const normalizedName = this.providerAliases[name] || name;
    const provider = this.providers.get(normalizedName);
    if (!provider) {
      throw new Error(`LLM provider '${name}' not found`);
    }
    return provider;
  }

  private async syncApiKey(
    providerName: string,
    role: 'primary' | 'fallback',
    userId?: string,
  ): Promise<void> {
    const normalizedName = this.providerAliases[providerName] || providerName;
    const provider = this.providers.get(normalizedName);
    if (!provider) return;
    const resolvedKey = await this.resolveEffectiveApiKey(role, userId);
    if (resolvedKey) {
      provider.updateApiKey(resolvedKey);
    }
  }

  private async resolveEffectiveApiKey(
    role: 'primary' | 'fallback',
    userId?: string,
  ): Promise<string> {
    await this.ensureUserKeyColumns();

    if (userId) {
      const user = await this.userRepository.findOne({
        where: { id: userId },
        select: ['id', 'primaryLlmApiKeyEncrypted', 'fallbackLlmApiKeyEncrypted'],
      });

      const encrypted =
        role === 'primary'
          ? user?.primaryLlmApiKeyEncrypted
          : user?.fallbackLlmApiKeyEncrypted;

      if (encrypted) {
        try {
          const decrypted = this.decryptSecret(encrypted);
          if (decrypted.trim()) {
            return decrypted;
          }
        } catch (error: any) {
          this.logger.warn(
            `Failed to decrypt ${role} personal LLM key for user ${userId}: ${error.message}`,
          );
        }
      }
    }

    return this.settingsService.getResolvedApiKey(role);
  }

  private async ensureUserKeyColumns(): Promise<void> {
    if (this.userKeyColumnsEnsured) {
      return;
    }

    await this.userRepository.query(
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_llm_api_key VARCHAR(1000) DEFAULT NULL',
    );
    await this.userRepository.query(
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS fallback_llm_api_key VARCHAR(1000) DEFAULT NULL',
    );

    this.userKeyColumnsEnsured = true;
  }

  private async callProvider(
    providerName: string,
    prompt: string,
    options: LLMOptions,
    role: 'primary' | 'fallback' = 'primary',
    userId?: string,
  ): Promise<LLMResponse> {
    await this.syncApiKey(providerName, role, userId);
    const provider = this.getProvider(providerName);
    return provider.generate(prompt, options);
  }

  private async checkProviderHealth(
    providerName: string,
    role: 'primary' | 'fallback',
    userId?: string,
  ): Promise<boolean> {
    const cacheKey = `${providerName}-${role}-${userId || 'global'}`;
    const cached = this.healthCache.get(cacheKey);
    const now = Date.now();

    if (cached && now - cached.timestamp < this.HEALTH_CACHE_TTL_MS) {
      return cached.status;
    }

    await this.syncApiKey(providerName, role, userId);
    const provider = this.getProvider(providerName);
    const status = await provider.healthCheck();

    this.healthCache.set(cacheKey, { status, timestamp: now });
    return status;
  }

  private calculateCost(response: LLMResponse): number {
    const provider = this.providers.get(response.provider);
    const modelInfo = provider?.getModelInfo();
    if (!modelInfo) return 0;
    
    const inputTokens = response.usage.inputTokens;
    const cachedTokens = response.usage.cachedInputTokens || 0;
    
    // Safety check: cached tokens should never exceed total input tokens
    const actualCached = Math.min(cachedTokens, inputTokens);
    const freshTokens = inputTokens - actualCached;
    
    // AI providers (like OpenAI and Anthropic) typically offer a 50% discount 
    // for tokens that are already in their cache from a previous identical request.
    const CACHE_DISCOUNT_FACTOR = 0.5;
    
    const inputCost = (freshTokens * modelInfo.costPerInputToken) + 
                     (actualCached * modelInfo.costPerInputToken * CACHE_DISCOUNT_FACTOR);
                     
    const outputCost = response.usage.outputTokens * modelInfo.costPerOutputToken;
    
    return inputCost + outputCost;
  }

  private async recordUsage(
    callOptions: LlmCallOptions,
    response: LLMResponse,
    status: LlmCallStatus,
  ): Promise<void> {
    try {
      const providerEnum =
        response.provider === 'openai'
          ? LlmProvider.OPENAI
          : response.provider === 'google'
          ? LlmProvider.GEMINI
          : LlmProvider.GROQ;
      
      const cost = response.costEuro ?? this.calculateCost(response);

      await this.tokenTracker.record({
        userId: callOptions.userId,
        provider: providerEnum,
        model: response.model,
        actionType: callOptions.actionType,
        inputTokens: response.usage.inputTokens,
        outputTokens: response.usage.outputTokens,
        costEuro: cost,
        latencyMs: response.latencyMs,
        status,
        relatedEntityType: callOptions.relatedEntityType,
        relatedEntityId: callOptions.relatedEntityId,
        cachedInputTokens: response.usage.cachedInputTokens || 0,
        isCached: response.isCached || false,
      });
    } catch (error: any) {
      this.logger.error(`Failed to record token usage [action=${callOptions.actionType}]: ${error.message}`, error.stack);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private decryptSecret(encryptedData: string): string {
    const [ivBase64, authTagBase64, ciphertext] = encryptedData.split(':');
    const key = Buffer.from(
      this.configService.get<string>('AES_ENCRYPTION_KEY', '0'.repeat(64)),
      'hex',
    );
    const iv = Buffer.from(ivBase64, 'base64');
    const authTag = Buffer.from(authTagBase64, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }
}
