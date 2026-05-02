import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  TokenUsage,
  LlmProvider,
  LlmActionType,
  LlmCallStatus,
  RelatedEntityType,
} from './entities/token-usage.entity';

/**
 * Token Tracker Service
 *
 * Logs every LLM API call to the `token_usage` table (per backend.md Section 5.4).
 * Provides query methods for budget calculations and analytics.
 *
 * All records are immutable — no updates or deletes.
 */
export interface TokenUsageRecord {
  userId: string;
  provider: LlmProvider;
  model: string;
  actionType: LlmActionType;
  inputTokens: number;
  outputTokens: number;
  costEuro: number;
  latencyMs: number;
  status: LlmCallStatus;
  relatedEntityType?: RelatedEntityType;
  relatedEntityId?: string;
  cachedInputTokens?: number;
  isCached?: boolean;
}

@Injectable()
export class TokenTrackerService implements OnModuleInit {
  private readonly logger = new Logger(TokenTrackerService.name);

  constructor(
    @InjectRepository(TokenUsage)
    private readonly tokenUsageRepository: Repository<TokenUsage>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureEnumValues();
  }

  private async ensureEnumValues(): Promise<void> {
    const missing = [
      'parsing',
      'generation',
      'requirement_scoring',
      'test_case_evaluation',
      'coverage_analysis',
      'chatbot_query',
      'chatbot_action',
      'chatbot_jira',
    ];

    for (const value of missing) {
      try {
        await this.tokenUsageRepository.query(
          `ALTER TYPE token_usage_action_type_enum ADD VALUE IF NOT EXISTS '${value}'`,
        );
      } catch (err: any) {
        this.logger.warn(`Could not ensure enum value '${value}': ${err.message}`);
      }
    }
  }

  /**
   * Record a single LLM call.
   */
  async record(record: TokenUsageRecord): Promise<TokenUsage> {
    const entry = this.tokenUsageRepository.create({
      userId: record.userId,
      provider: record.provider,
      model: record.model,
      actionType: record.actionType,
      inputTokens: record.inputTokens,
      outputTokens: record.outputTokens,
      costEuro: record.costEuro,
      latencyMs: record.latencyMs,
      status: record.status,
      relatedEntityType: record.relatedEntityType || null,
      relatedEntityId: record.relatedEntityId || null,
      cachedInputTokens: record.cachedInputTokens || 0,
      isCached: record.isCached || false,
    });

    const saved = await this.tokenUsageRepository.save(entry);

    this.logger.debug({
      message: 'Token usage recorded',
      provider: record.provider,
      model: record.model,
      actionType: record.actionType,
      cost: record.costEuro,
      tokens: record.inputTokens + record.outputTokens,
    });

    return saved;
  }

  /**
   * Get total cost for the current month.
   */
  async getMonthlyTotalCost(): Promise<number> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const result = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select('COALESCE(SUM(tu.cost_euro), 0)', 'total')
      .where('tu.created_at >= :startOfMonth', { startOfMonth })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .getRawOne();

    return parseFloat(result?.total || '0');
  }

  /**
   * Get total cost for a specific user today.
   */
  async getUserDailyCost(userId: string): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const result = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select('COALESCE(SUM(tu.cost_euro), 0)', 'total')
      .where('tu.user_id = :userId', { userId })
      .andWhere('tu.created_at >= :startOfDay', { startOfDay })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .getRawOne();

    return parseFloat(result?.total || '0');
  }

  /**
   * Get monthly cost breakdown by action type (generation, chatbot, parsing).
   */
  async getMonthlyCostByAction(): Promise<Record<string, number>> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const results = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select('tu.action_type', 'actionType')
      .addSelect('COALESCE(SUM(tu.cost_euro), 0)', 'total')
      .where('tu.created_at >= :startOfMonth', { startOfMonth })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .groupBy('tu.action_type')
      .getRawMany();

    const breakdown: Record<string, number> = {};
    for (const row of results) {
      breakdown[row.actionType] = parseFloat(row.total);
    }
    return breakdown;
  }

  /**
   * Get token usage stats for dashboard (daily, weekly, monthly).
   */
  async getUsageStats(period: 'daily' | 'weekly' | 'monthly'): Promise<{
    totalCost: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCalls: number;
    byProvider: Record<string, { cost: number; calls: number }>;
  }> {
    const startDate = new Date();
    if (period === 'daily') {
      startDate.setHours(0, 0, 0, 0);
    } else if (period === 'weekly') {
      startDate.setDate(startDate.getDate() - 7);
    } else {
      startDate.setDate(1);
      startDate.setHours(0, 0, 0, 0);
    }

    const overall = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select([
        'COALESCE(SUM(tu.cost_euro), 0) as "totalCost"',
        'COALESCE(SUM(tu.input_tokens), 0) as "totalInputTokens"',
        'COALESCE(SUM(tu.output_tokens), 0) as "totalOutputTokens"',
        'COUNT(*) as "totalCalls"',
      ])
      .where('tu.created_at >= :startDate', { startDate })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .getRawOne();

    const byProvider = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select('tu.provider', 'provider')
      .addSelect('COALESCE(SUM(tu.cost_euro), 0)', 'cost')
      .addSelect('COUNT(*)', 'calls')
      .where('tu.created_at >= :startDate', { startDate })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .groupBy('tu.provider')
      .getRawMany();

    const providerBreakdown: Record<string, { cost: number; calls: number }> = {};
    for (const row of byProvider) {
      providerBreakdown[row.provider] = {
        cost: parseFloat(row.cost),
        calls: parseInt(row.calls, 10),
      };
    }

    return {
      totalCost: parseFloat(overall?.totalCost || '0'),
      totalInputTokens: parseInt(overall?.totalInputTokens || '0', 10),
      totalOutputTokens: parseInt(overall?.totalOutputTokens || '0', 10),
      totalCalls: parseInt(overall?.totalCalls || '0', 10),
      byProvider: providerBreakdown,
    };
  }
}
