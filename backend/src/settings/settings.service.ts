import { Injectable, Logger, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/entities/app-config.entity';
import { TokenTrackerService } from '../llm/token-tracker.service';

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly FEATURE_FLAGS_KEY = 'feature_flags_settings';

  constructor(
    @InjectRepository(AppConfig)
    private readonly configRepository: Repository<AppConfig>,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => TokenTrackerService))
    private readonly tokenTracker: TokenTrackerService,
  ) {}

  /**
   * Get LLM settings (merged .env + DB overrides)
   * API keys are masked in the response for security
   */
  async getLlmSettings() {
    const dbConfig = await this.configRepository.findOne({ where: { key: 'llm_settings' } });
    const envConfig = this.configService.get('llm');

    const merged = {
      ...(envConfig || {}),
      ...(dbConfig?.value || {}),
    };

    // Mask API keys in response - show only last 4 chars
    return {
      ...merged,
      primary: {
        ...merged.primary,
        apiKey: this.maskApiKey(merged.primary?.apiKey),
      },
      fallback: {
        ...merged.fallback,
        apiKey: this.maskApiKey(merged.fallback?.apiKey),
      },
    };
  }

  /**
   * Returns the real (unmasked) API key for a given role.
   * DB value wins if present; falls back to the .env value.
   * For internal use only — never expose in HTTP responses.
   */
  async getResolvedApiKey(role: 'primary' | 'fallback'): Promise<string> {
    const dbConfig = await this.configRepository.findOne({ where: { key: 'llm_settings' } });
    const dbKey: string | undefined = dbConfig?.value?.[role]?.apiKey;

    // Use DB key only if it exists, is non-empty, and is not a masked placeholder
    if (dbKey && typeof dbKey === 'string' && dbKey.length > 0 && !/^\*+/.test(dbKey)) {
      return dbKey;
    }

    return this.configService.get<string>(`llm.${role}.apiKey`, '');
  }

  private maskApiKey(key?: string): string {
    if (!key) return '';
    if (key.length <= 8) return '****';
    return '*'.repeat(key.length - 4) + key.slice(-4);
  }

  /**
   * Update LLM settings in DB
   * Skips API key updates if the value is masked (unchanged)
   */
  async updateLlmSettings(value: any, userId: string) {
    let config = await this.configRepository.findOne({ where: { key: 'llm_settings' } });

    if (!config) {
      config = this.configRepository.create({
        key: 'llm_settings',
        description: 'Runtime LLM provider and model overrides',
      });
    }

    const existing = config.value || {};
    const incoming = { ...value };

    // Don't overwrite API keys if the incoming value is masked (all asterisks + last 4)
    if (incoming.primary?.apiKey && /^\*+/.test(incoming.primary.apiKey)) {
      incoming.primary = { ...incoming.primary, apiKey: existing.primary?.apiKey };
    }
    if (incoming.fallback?.apiKey && /^\*+/.test(incoming.fallback.apiKey)) {
      incoming.fallback = { ...incoming.fallback, apiKey: existing.fallback?.apiKey };
    }

    config.value = { ...existing, ...incoming };
    config.updatedBy = userId;

    await this.configRepository.save(config);
    this.logger.log(`LLM settings updated by user ${userId}`);

    // Return masked version
    return this.getLlmSettings();
  }

  /**
   * Test an LLM provider API key by making a lightweight request
   */
  async testLlmConnection(provider: string, apiKey: string): Promise<{ success: boolean; message: string }> {
    try {
      switch (provider) {
        case 'openai': {
          const { default: OpenAI } = await import('openai');
          const client = new OpenAI({ apiKey });
          await client.models.list();
          return { success: true, message: 'Connected to OpenAI successfully' };
        }
        case 'groq': {
          const Groq = (await import('groq-sdk')).default;
          const client = new Groq({ apiKey });
          await client.models.list();
          return { success: true, message: 'Connected to Groq successfully' };
        }
        case 'gemini': {
          const { default: OpenAI } = await import('openai');
          const client = new OpenAI({
            apiKey,
            baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
          });

          await client.chat.completions.create({
            model: 'gemini-1.5-flash',
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 1,
            temperature: 0,
          });

          return { success: true, message: 'Connected to Gemini successfully' };
        }
        case 'testleaf':
        case 'anthropic': {
          // For providers without SDK integration yet, validate key format
          if (!apiKey || apiKey.length < 10) {
            return { success: false, message: 'API key appears too short' };
          }
          return { success: true, message: `API key format accepted for ${provider}` };
        }
        default:
          return { success: false, message: `Unsupported provider: ${provider}` };
      }
    } catch (error: any) {
      this.logger.warn(`LLM connection test failed for ${provider}: ${error.message}`);
      
      // Handle the common Google OpenAI shim 429 error (Too Many Requests)
      if (error.message?.includes('429') || error.status === 429) {
        return { 
          success: false, 
          message: 'Rate limit exceeded (Google AI Studio Free Tier). Please wait a minute and try again.'
        };
      }
      
      return { success: false, message: error.message || 'Connection failed' };
    }
  }

  /**
   * Reset LLM settings to factory defaults by deleting DB overrides
   */
  async resetLlmSettings(userId: string) {
    const config = await this.configRepository.findOne({ where: { key: 'llm_settings' } });
    if (config) {
      await this.configRepository.remove(config);
      this.logger.log(`LLM settings reset to defaults by user ${userId}`);
    }
    return this.getLlmSettings();
  }

  /**
   * Get Budget settings (merged .env + DB overrides)
   */
  async getBudgetSettings() {
    const dbConfig = await this.configRepository.findOne({ where: { key: 'budget_settings' } });
    const envConfig = this.configService.get('budget');

    return {
      ...(envConfig || {}),
      ...(dbConfig?.value || {}),
    };
  }

  /**
   * Update Budget settings in DB
   * Validates that allocation percentages sum to 100
   */
  async updateBudgetSettings(value: any, userId: string) {
    // Validate allocation percentages if provided
    if (value.allocation) {
      const total = (value.allocation.generation ?? 0) + 
                   (value.allocation.chatbot ?? 0) + 
                   (value.allocation.parsing ?? 0);
      if (total !== 100) {
        throw new Error(`Allocation percentages must sum to 100%, got ${total}%`);
      }
    }

    let config = await this.configRepository.findOne({ where: { key: 'budget_settings' } });

    if (!config) {
      config = this.configRepository.create({
        key: 'budget_settings',
        description: 'Runtime budget thresholds and allocation overrides',
      });
    }

    config.value = { ...(config.value || {}), ...value };
    config.updatedBy = userId;

    await this.configRepository.save(config);
    this.logger.log(`Budget settings updated by user ${userId}`);
    return config.value;
  }

  /**
   * Get current budget usage for the calendar month with breakdown by action type
   */
  async getBudgetUsage() {
    const now = new Date();
    
    // Total spent this month from token usage table
    const totalCost = await this.tokenTracker.getMonthlyTotalCost();
    const costByAction = await this.tokenTracker.getMonthlyCostByAction();
    const settings = await this.getBudgetSettings();

    const limit = settings.monthlyBudgetEur || 0;
    const percentage = limit > 0 ? (totalCost / limit) * 100 : 0;

    // Build breakdown with percentages
    const breakdown: Record<string, { cost: number; percent: number }> = {};
    const actionTypes = ['generation', 'chatbot_query', 'chatbot_action', 'chatbot_jira', 'parsing', 'intent'];
    
    for (const actionType of actionTypes) {
      const cost = costByAction[actionType] ? parseFloat(costByAction[actionType].toString()) : 0;
      const percent = totalCost > 0 ? (cost / totalCost) * 100 : 0;
      breakdown[actionType] = { cost, percent };
    }

    return {
      totalCost: parseFloat(totalCost.toString()),
      limit,
      percentage,
      currency: 'EUR',
      period: `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`,
      breakdown,
    };
  }

  async getFeatureFlags() {
    const dbConfig = await this.configRepository.findOne({ where: { key: this.FEATURE_FLAGS_KEY } });

    if (!dbConfig?.value) {
      return {
        flags: {},
        lastUpdated: new Date().toISOString(),
      };
    }

    return {
      ...(dbConfig.value || {}),
      lastUpdated: dbConfig.updatedAt?.toISOString?.() || dbConfig.value?.lastUpdated || new Date().toISOString(),
    };
  }

  async updateFeatureFlags(value: any, userId: string) {
    let config = await this.configRepository.findOne({ where: { key: this.FEATURE_FLAGS_KEY } });

    if (!config) {
      config = this.configRepository.create({
        key: this.FEATURE_FLAGS_KEY,
        description: 'Runtime feature flags overrides',
      });
    }

    config.value = {
      ...(value || {}),
      lastUpdated: new Date().toISOString(),
    };
    config.updatedBy = userId;

    await this.configRepository.save(config);
    this.logger.log(`Feature flags updated by user ${userId}`);

    return this.getFeatureFlags();
  }

  async resetFeatureFlags(userId: string) {
    const config = await this.configRepository.findOne({ where: { key: this.FEATURE_FLAGS_KEY } });
    if (config) {
      await this.configRepository.remove(config);
      this.logger.log(`Feature flags reset to defaults by user ${userId}`);
    }
    return this.getFeatureFlags();
  }
}
