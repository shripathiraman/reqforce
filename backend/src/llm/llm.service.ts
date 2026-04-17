import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpenAIProvider } from './providers/openai.provider';
import { GroqProvider } from './providers/groq.provider';
import { TokenTrackerService, TokenUsageRecord } from './token-tracker.service';
import { BudgetManagerService, BudgetCheckResult } from './budget-manager.service';
import {
  ILLMProvider,
  LLMOptions,
  LLMResponse,
} from '../common/interfaces/llm-provider.interface';
import {
  LlmProvider,
  LlmActionType,
  LlmCallStatus,
  RelatedEntityType,
} from './entities/token-usage.entity';
import { ZodSchema } from 'zod';
import { SettingsService } from '../settings/settings.service';
import { Inject, forwardRef } from '@nestjs/common';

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
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly providers: Map<string, ILLMProvider> = new Map();

  /** Resolved names (moved to dynamic getters) */

  constructor(
    private readonly configService: ConfigService,
    private readonly openaiProvider: OpenAIProvider,
    private readonly groqProvider: GroqProvider,
    private readonly tokenTracker: TokenTrackerService,
    private readonly budgetManager: BudgetManagerService,
    @Inject(forwardRef(() => SettingsService))
    private readonly settingsService: SettingsService,
  ) {
    this.providers.set('openai', openaiProvider);
    this.providers.set('groq', groqProvider);

    this.logger.log('LLM service initialized (dynamic routing enabled)');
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
    // 1. Resolve model for primary provider (unless caller explicitly provided one)
    const resolvedModel = options.model || (await this.resolveModel(modelTier, 'primary'));
    const resolvedOptions = { ...options, model: resolvedModel };

    const primaryProviderName = await this.resolveProviderName('primary');
    const provider = this.getProvider(primaryProviderName);
    const estimatedTokens = provider.estimateTokens(prompt) + resolvedOptions.maxTokens;
    const modelInfo = provider.getModelInfo();
    const estimatedCost =
      provider.estimateTokens(prompt) * modelInfo.costPerInputToken +
      resolvedOptions.maxTokens * modelInfo.costPerOutputToken;

    const purposeMap: Record<string, 'generation' | 'chatbot' | 'parsing'> = {
      [LlmActionType.GENERATION]: 'generation',
      [LlmActionType.PARSING]: 'parsing',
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

    // 3. Call with retry logic
    const retryCount = this.configService.get<number>('llm.retryCount', 2);
    const backoffBase = this.configService.get<number>('llm.retryBackoffBaseMs', 1000);

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retryCount; attempt++) {
      try {
        const response = await this.callProvider(activeProviderName, prompt, activeOptions);

        // 4. Record successful usage
        await this.recordUsage(callOptions, response, LlmCallStatus.SUCCESS);

        return response;
      } catch (error: any) {
        lastError = error;

        // Record failed attempt
        await this.recordUsage(
          callOptions,
          {
            content: '',
            usage: { inputTokens: 0, outputTokens: 0 },
            model: activeOptions.model || 'unknown',
            latencyMs: 0,
            provider: activeProviderName,
          },
          error.message?.includes('timeout') ? LlmCallStatus.TIMEOUT : LlmCallStatus.FAILED,
        );

        if (attempt < retryCount) {
          const backoffMs = backoffBase * Math.pow(2, attempt); // 1s, 2s, 4s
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
      this.logger.warn(
        `All retries failed on ${primaryProviderName}, trying ${fallbackProviderName} fallback with model ${fallbackModel}`,
      );
      try {
        const fallbackOptions = { ...resolvedOptions, model: fallbackModel };
        const response = await this.callProvider(fallbackProviderName, prompt, fallbackOptions);
        await this.recordUsage(callOptions, response, LlmCallStatus.SUCCESS);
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
  ): Promise<{ data: T; usage: { inputTokens: number; outputTokens: number } }> {
    // Resolve model for primary provider (unless caller explicitly provided one)
    const resolvedModel = options.model || (await this.resolveModel(modelTier, 'primary'));
    const resolvedOptions = { ...options, model: resolvedModel };

    const providerName = await this.resolveProviderName('primary');
    const provider = this.getProvider(providerName);

    try {
      const result = await provider.parse(prompt, schema, resolvedOptions);

      // Record usage
      await this.recordUsage(
        callOptions,
        {
          content: result.raw,
          usage: result.usage,
          model: resolvedOptions.model || 'unknown',
          latencyMs: 0,
          provider: providerName,
        },
        LlmCallStatus.SUCCESS,
      );

      return { data: result.data, usage: result.usage };
    } catch (primaryError: any) {
      // Try fallback provider
      const fallbackProviderName = await this.resolveProviderName('fallback');
      this.logger.warn(
        `Structured generation failed on ${providerName}, trying ${fallbackProviderName} fallback: ${primaryError.message}`,
      );

      const fallbackModel = await this.resolveModel(modelTier, 'fallback');
      const fallbackOptions = { ...options, model: fallbackModel };
      const fallbackProvider = this.getProvider(fallbackProviderName);

      const result = await fallbackProvider.parse(prompt, schema, fallbackOptions);

      await this.recordUsage(
        callOptions,
        {
          content: result.raw,
          usage: result.usage,
          model: fallbackModel,
          latencyMs: 0,
          provider: fallbackProviderName,
        },
        LlmCallStatus.SUCCESS,
      );

      return { data: result.data, usage: result.usage };
    }
  }

  /**
   * Get health status for all registered providers.
   */
  async getProvidersHealth(): Promise<Record<string, boolean>> {
    const health: Record<string, boolean> = {};
    for (const [name, provider] of this.providers) {
      health[name] = await provider.healthCheck();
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
    const provider = this.providers.get(name);
    if (!provider) {
      throw new Error(`LLM provider '${name}' not found`);
    }
    return provider;
  }

  private async callProvider(
    providerName: string,
    prompt: string,
    options: LLMOptions,
  ): Promise<LLMResponse> {
    const provider = this.getProvider(providerName);
    return provider.generate(prompt, options);
  }

  private async recordUsage(
    callOptions: LlmCallOptions,
    response: LLMResponse,
    status: LlmCallStatus,
  ): Promise<void> {
    try {
      const providerEnum =
        response.provider === 'openai' ? LlmProvider.OPENAI : LlmProvider.GROQ;
      const modelInfo = this.providers.get(response.provider)?.getModelInfo();
      const cost = modelInfo
        ? response.usage.inputTokens * modelInfo.costPerInputToken +
          response.usage.outputTokens * modelInfo.costPerOutputToken
        : 0;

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
      });
    } catch (error: any) {
      // Don't fail the main operation if tracking fails
      this.logger.error(`Failed to record token usage: ${error.message}`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
