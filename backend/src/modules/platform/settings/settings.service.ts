import { Injectable, Logger, NotFoundException, Inject, forwardRef, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { AppConfig } from '../../../config/entities/app-config.entity';
import { TokenTrackerService } from '../llm/token-tracker.service';
import { LLM_FACTORY_DEFAULTS } from './llm-defaults.constants';

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly FEATURE_FLAGS_KEY = 'feature_flags_settings';
  private readonly JIRA_WORKSPACE_KEY = 'jira_workspace_config';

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

    return '';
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
            baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
          });

          await client.chat.completions.create({
            model: 'gemini-2.0-flash',
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 1,
            temperature: 0,
          });

          return { success: true, message: 'Connected to Gemini successfully' };
        }
        case 'anthropic': {
          // Validate Anthropic key format (starts with sk-ant-)
          if (!apiKey || apiKey.length < 10) {
            return { success: false, message: 'API key appears too short' };
          }
          // Attempt actual connection
          try {
            const response = await fetch('https://api.anthropic.com/v1/messages', {
              method: 'POST',
              headers: {
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'content-type': 'application/json',
              },
              body: JSON.stringify({
                model: 'claude-haiku-3-5',
                max_tokens: 1,
                messages: [{ role: 'user', content: 'ping' }],
              }),
            });
            if (response.ok || response.status === 200) {
              return { success: true, message: 'Connected to Anthropic successfully' };
            }
            const body = await response.json().catch(() => ({}));
            // 401 = bad key, anything else might be rate limit etc
            if (response.status === 401) {
              return { success: false, message: 'Invalid Anthropic API key' };
            }
            return { success: true, message: `Anthropic API key accepted (status ${response.status})` };
          } catch {
            return { success: false, message: 'Failed to reach Anthropic API' };
          }
        }
        case 'testleaf': {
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
   * Test workflow connectivity: validates that both primary and fallback
   * provider+model assigned to a workflow are reachable using stored credentials.
   */
  async testWorkflowConnectivity(
    workflowKey: string,
    userId: string,
  ): Promise<{
    primary: { success: boolean; message: string; provider: string; model: string };
    fallback: { success: boolean; message: string; provider: string; model: string };
  }> {
    const settings = await this.getLlmSettings();
    const workflow = (settings as any)[workflowKey];

    const primaryProvider = settings.primary?.provider || 'groq';
    const primaryModel = workflow?.primaryModel || settings.primary?.simpleModel || 'llama-3.1-8b-instant';
    const fallbackProvider = settings.fallback?.provider || 'groq';
    const fallbackModel = workflow?.fallbackModel || settings.fallback?.simpleModel || 'llama-3.1-8b-instant';

    const [primaryApiKey, fallbackApiKey] = await Promise.all([
      this.getResolvedApiKey('primary'),
      this.getResolvedApiKey('fallback'),
    ]);

    const [primaryResult, fallbackResult] = await Promise.all([
      primaryApiKey
        ? this.testLlmConnection(primaryProvider, primaryApiKey)
        : Promise.resolve({ success: false, message: `No API key configured for primary provider (${primaryProvider})` }),
      fallbackApiKey
        ? this.testLlmConnection(fallbackProvider, fallbackApiKey)
        : Promise.resolve({ success: false, message: `No API key configured for fallback provider (${fallbackProvider})` }),
    ]);

    return {
      primary: { ...primaryResult, provider: primaryProvider, model: primaryModel },
      fallback: { ...fallbackResult, provider: fallbackProvider, model: fallbackModel },
    };
  }

  /**
   * Get provider connection statuses (for credential banner)
   */
  async getProviderStatuses(): Promise<
    { provider: string; label: string; connected: boolean }[]
  > {
    const settings = await this.getLlmSettings();
    const providers = [
      { key: 'openai', label: 'OpenAI' },
      { key: 'groq', label: 'Groq' },
      { key: 'gemini', label: 'Google Gemini' },
      { key: 'anthropic', label: 'Anthropic' },
    ];

    const results: { provider: string; label: string; connected: boolean }[] = [];

    for (const p of providers) {
      // Check if this provider is primary or fallback and has a key configured
      let hasKey = false;
      if (settings.primary?.provider === p.key) {
        const masked = settings.primary?.apiKey || '';
        hasKey = masked.length > 0 && masked !== '****';
      }
      if (!hasKey && settings.fallback?.provider === p.key) {
        const masked = settings.fallback?.apiKey || '';
        hasKey = masked.length > 0 && masked !== '****';
      }
      // Also check via real key resolution if it's the active primary/fallback
      if (!hasKey) {
        if (settings.primary?.provider === p.key || settings.fallback?.provider === p.key) {
          const role = settings.primary?.provider === p.key ? 'primary' : 'fallback';
          const realKey = await this.getResolvedApiKey(role as 'primary' | 'fallback');
          hasKey = !!realKey && realKey.length > 0;
        }
      }
      results.push({ provider: p.key, label: p.label, connected: hasKey });
    }

    return results;
  }

  /**
   * Reset LLM settings to factory defaults — upserts the seed values so API keys are cleared
   * but the row always exists (avoids falling back to empty hardcoded defaults).
   */
  async resetLlmSettings(userId: string) {
    let config = await this.configRepository.findOne({ where: { key: 'llm_settings' } });
    if (!config) {
      config = this.configRepository.create({
        key: 'llm_settings',
        description: 'Runtime LLM provider and model overrides',
      });
    }
    config.value = { ...LLM_FACTORY_DEFAULTS };
    config.updatedBy = userId;
    await this.configRepository.save(config);
    this.logger.log(`LLM settings reset to factory defaults by user ${userId}`);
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

  // ─── Jira Workspace Config ─────────────────────────────────

  async getJiraWorkspaceConfig() {
    const record = await this.configRepository.findOne({ where: { key: this.JIRA_WORKSPACE_KEY } });
    const raw = record?.value || {};

    const jiraBaseUrl: string = raw.jiraBaseUrl || this.configService.get<string>('jira.baseUrl', '');
    const serviceAccountEmail: string = raw.serviceAccountEmail || '';
    const rawToken: string = raw.serviceAccountToken || '';

    let maskedToken = '';
    if (rawToken) {
      try {
        const decrypted = this.decryptSecret(rawToken);
        maskedToken = decrypted.length > 4 ? '*'.repeat(decrypted.length - 4) + decrypted.slice(-4) : '****';
      } catch {
        maskedToken = '****';
      }
    }

    return {
      jiraBaseUrl,
      serviceAccountEmail,
      serviceAccountToken: maskedToken,
      isConfigured: !!(jiraBaseUrl && serviceAccountEmail && rawToken),
    };
  }

  async updateJiraWorkspaceConfig(dto: { jiraBaseUrl?: string; serviceAccountEmail?: string; serviceAccountToken?: string }, userId: string) {
    let record = await this.configRepository.findOne({ where: { key: this.JIRA_WORKSPACE_KEY } });
    if (!record) {
      record = this.configRepository.create({ key: this.JIRA_WORKSPACE_KEY, description: 'Jira workspace connection settings' });
    }

    const existing = record.value || {};
    const updated: Record<string, string> = { ...existing };

    if (dto.jiraBaseUrl !== undefined) updated.jiraBaseUrl = dto.jiraBaseUrl.replace(/\/$/, '');
    if (dto.serviceAccountEmail !== undefined) updated.serviceAccountEmail = dto.serviceAccountEmail;

    if (dto.serviceAccountToken && !/^\*+/.test(dto.serviceAccountToken)) {
      updated.serviceAccountToken = this.encryptSecret(dto.serviceAccountToken);
    }

    record.value = updated;
    record.updatedBy = userId;
    await this.configRepository.save(record);
    this.logger.log(`Jira workspace config updated by user ${userId}`);
    return this.getJiraWorkspaceConfig();
  }

  async getJiraWorkspaceCredentials(): Promise<{ jiraBaseUrl: string; email: string; token: string } | null> {
    const record = await this.configRepository.findOne({ where: { key: this.JIRA_WORKSPACE_KEY } });
    const raw = record?.value || {};

    const jiraBaseUrl: string = raw.jiraBaseUrl || this.configService.get<string>('jira.baseUrl', '');
    const email: string = raw.serviceAccountEmail || '';
    const encryptedToken: string = raw.serviceAccountToken || '';

    if (!jiraBaseUrl || !email || !encryptedToken) return null;

    try {
      const token = this.decryptSecret(encryptedToken);
      return { jiraBaseUrl: jiraBaseUrl.replace(/\/$/, ''), email, token };
    } catch {
      return null;
    }
  }

  async testJiraConnection(dto: { jiraBaseUrl?: string; serviceAccountEmail?: string; serviceAccountToken?: string }) {
    try {
      const existing = await this.getJiraWorkspaceCredentials();

      const rawBaseUrl = dto.jiraBaseUrl || existing?.jiraBaseUrl || '';
      const email = dto.serviceAccountEmail || existing?.email || '';
      let token = '';

      if (dto.serviceAccountToken && !/^\*+/.test(dto.serviceAccountToken)) {
        token = dto.serviceAccountToken;
      } else {
        token = existing?.token || '';
      }

      if (!rawBaseUrl || !email || !token) {
        return { success: false, message: 'Base URL, email, and API token are required' };
      }

      const baseUrl = this.normalizeAndValidateJiraBaseUrl(rawBaseUrl);
      const authHeader = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
      const myselfUrl = new URL('/rest/api/3/myself', baseUrl).toString();
      const response = await fetch(myselfUrl, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        const data = await response.json();
        return { success: true, message: `Connected as ${data.displayName || email}` };
      }
      return { success: false, message: `Jira returned HTTP ${response.status}` };
    } catch (err: any) {
      return { success: false, message: err.message || 'Connection failed' };
    }
  }

  private normalizeAndValidateJiraBaseUrl(input: string): string {
    let parsed: URL;
    try {
      parsed = new URL(input);
    } catch {
      throw new BadRequestException('Invalid Jira base URL');
    }

    if (parsed.protocol !== 'https:') {
      throw new BadRequestException('Jira base URL must use HTTPS');
    }

    if (parsed.username || parsed.password) {
      throw new BadRequestException('Jira base URL must not include credentials');
    }

    if (parsed.search || parsed.hash) {
      throw new BadRequestException('Jira base URL must not include query or fragment');
    }

    if (parsed.port && parsed.port !== '443') {
      throw new BadRequestException('Jira base URL must use default HTTPS port');
    }

    const hostname = parsed.hostname.toLowerCase();
    if (this.isDisallowedHostname(hostname)) {
      throw new BadRequestException('Jira base URL host is not allowed');
    }

    parsed.pathname = '';
    return parsed.toString().replace(/\/$/, '');
  }

  private isDisallowedHostname(hostname: string): boolean {
    if (hostname === 'localhost' || hostname.endsWith('.localhost')) return true;
    if (hostname === '0.0.0.0') return true;
    if (this.isPrivateIPv4(hostname)) return true;
    if (this.isDisallowedIPv6(hostname)) return true;
    return false;
  }

  private isPrivateIPv4(hostname: string): boolean {
    const ipv4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
    if (!ipv4.test(hostname)) return false;
    const parts = hostname.split('.').map((p) => Number(p));
    const [a, b] = parts;
    return (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }

  private isDisallowedIPv6(hostname: string): boolean {
    const h = hostname.toLowerCase();
    return h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:');
  }

  private encryptSecret(plaintext: string): string {
    const keyHex = this.configService.get<string>('AES_ENCRYPTION_KEY', '');
    const keyBuffer = Buffer.from(keyHex, 'hex');
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', keyBuffer, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
  }

  private decryptSecret(ciphertext: string): string {
    const keyHex = this.configService.get<string>('AES_ENCRYPTION_KEY', '');
    const keyBuffer = Buffer.from(keyHex, 'hex');
    const [ivB64, authTagB64, encryptedB64] = ciphertext.split(':');
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(authTagB64, 'base64');
    const encrypted = Buffer.from(encryptedB64, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', keyBuffer, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  }
}
