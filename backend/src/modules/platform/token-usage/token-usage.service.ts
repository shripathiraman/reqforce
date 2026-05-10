import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { TokenUsage, LlmActionType, LlmProvider, LlmCallStatus } from '../llm/entities/token-usage.entity';
import { User } from '../../../modules/identity/users/entities/user.entity';
import {
  TokenUsageDto,
  TokenUsageSummaryDto,
  ActionTypeBreakdownSummaryDto,
  ProviderBreakdownSummaryDto,
  DailyCostEntryDto,
  PaginatedTokenUsageResponseDto,
  TokenUsageQueryDto,
} from './dto/token-usage.dto';

@Injectable()
export class TokenUsageService {
  private readonly logger = new Logger(TokenUsageService.name);

  constructor(
    @InjectRepository(TokenUsage)
    private readonly tokenUsageRepository: Repository<TokenUsage>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * Get paginated token usage records with optional filters
   */
  async getTokenUsageList(query: TokenUsageQueryDto): Promise<PaginatedTokenUsageResponseDto> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    let qb = this.tokenUsageRepository.createQueryBuilder('tu')
      .leftJoinAndSelect('tu.user', 'user')
      .where('tu.status = :status', { status: LlmCallStatus.SUCCESS });

    // Apply filters
    if (query.startDate) {
      qb = qb.andWhere('tu.created_at >= :startDate', { startDate: new Date(query.startDate) });
    }

    if (query.endDate) {
      const endDate = new Date(query.endDate);
      endDate.setHours(23, 59, 59, 999);
      qb = qb.andWhere('tu.created_at <= :endDate', { endDate });
    }

    if (query.provider) {
      qb = qb.andWhere('tu.provider = :provider', { provider: query.provider });
    }

    if (query.actionType) {
      qb = qb.andWhere('tu.action_type = :actionType', { actionType: query.actionType });
    }

    if (query.status) {
      qb = qb.andWhere('tu.status = :status', { status: query.status });
    }

    // Apply sorting
    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    qb = qb.orderBy(`tu.${sortBy}`, sortOrder);

    const [data, total] = await Promise.all([
      qb.skip(skip).take(limit).getMany(),
      qb.getCount(),
    ]);

    return {
      data: data.map(this.mapToDto),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get summary statistics for charts and overview
   */
  async getTokenUsageSummary(startDate?: string, endDate?: string): Promise<TokenUsageSummaryDto> {
    // Default to current calendar month
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultEnd = new Date();

    const start = startDate ? new Date(startDate) : defaultStart;
    const end = endDate ? new Date(endDate) : defaultEnd;
    end.setHours(23, 59, 59, 999);

    // Base query for month
    let qb = this.tokenUsageRepository.createQueryBuilder('tu')
      .where('tu.created_at >= :start', { start })
      .andWhere('tu.created_at <= :end', { end })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS });

    // Get total stats
    const totals = await qb
      .select('COALESCE(SUM(tu.cost_euro), 0)', 'totalCost')
      .addSelect('COALESCE(SUM(tu.input_tokens + tu.output_tokens), 0)', 'totalTokens')
      .addSelect('COUNT(*)', 'totalCalls')
      .addSelect('COALESCE(AVG(tu.latency_ms), 0)', 'avgLatencyMs')
      .addSelect('COALESCE(SUM(tu.cached_input_tokens), 0)', 'totalTokensSaved')
      .addSelect('COUNT(*) FILTER (WHERE tu.is_cached = true)', 'cacheHits')
      .getRawOne();

    // Get breakdown by action type
    const actionTypeBreakdown = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select('tu.action_type', 'actionType')
      .addSelect('COALESCE(SUM(tu.cost_euro), 0)', 'cost')
      .addSelect('COALESCE(SUM(tu.input_tokens + tu.output_tokens), 0)', 'totalTokens')
      .addSelect('COUNT(*)', 'calls')
      .where('tu.created_at >= :start', { start })
      .andWhere('tu.created_at <= :end', { end })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .groupBy('tu.action_type')
      .getRawMany();

    // Get breakdown by provider
    const providerBreakdown = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select('tu.provider', 'provider')
      .addSelect('COALESCE(SUM(tu.cost_euro), 0)', 'cost')
      .addSelect('COALESCE(SUM(tu.input_tokens + tu.output_tokens), 0)', 'totalTokens')
      .addSelect('COUNT(*)', 'calls')
      .where('tu.created_at >= :start', { start })
      .andWhere('tu.created_at <= :end', { end })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .groupBy('tu.provider')
      .getRawMany();

    // Get daily cost trend (last 30 days)
    const dailyCosts = await this.tokenUsageRepository
      .createQueryBuilder('tu')
      .select("DATE(tu.created_at AT TIME ZONE 'UTC')", 'date')
      .addSelect('COALESCE(SUM(tu.cost_euro), 0)', 'cost')
      .addSelect('COALESCE(SUM(tu.input_tokens + tu.output_tokens), 0)', 'totalTokens')
      .addSelect('COUNT(*)', 'calls')
      .where('tu.created_at >= :start', { start })
      .andWhere('tu.created_at <= :end', { end })
      .andWhere('tu.status = :status', { status: LlmCallStatus.SUCCESS })
      .groupBy("DATE(tu.created_at AT TIME ZONE 'UTC')")
      .orderBy("DATE(tu.created_at AT TIME ZONE 'UTC')", 'ASC')
      .getRawMany();

    // Format breakdowns
    const byActionType: Record<string, ActionTypeBreakdownSummaryDto> = {};
    for (const row of actionTypeBreakdown) {
      byActionType[row.actionType] = {
        cost: parseFloat(row.cost) || 0,
        totalTokens: parseInt(row.totalTokens) || 0,
        calls: parseInt(row.calls) || 0,
      };
    }

    const byProvider: Record<string, ProviderBreakdownSummaryDto> = {};
    for (const row of providerBreakdown) {
      byProvider[row.provider] = {
        cost: parseFloat(row.cost) || 0,
        totalTokens: parseInt(row.totalTokens) || 0,
        calls: parseInt(row.calls) || 0,
      };
    }

    return {
      totalCost: parseFloat(totals?.totalCost) || 0,
      totalTokens: parseInt(totals?.totalTokens) || 0,
      totalCalls: parseInt(totals?.totalCalls) || 0,
      avgLatencyMs: parseFloat(totals?.avgLatencyMs) || 0,
      totalTokensSaved: parseInt(totals?.totalTokensSaved) || 0,
      cacheHitRate: totals?.totalCalls > 0 ? (parseInt(totals?.cacheHits) / parseInt(totals?.totalCalls)) * 100 : 0,
      byActionType,
      byProvider,
      dailyCost: dailyCosts.map((row) => ({
        date: row.date,
        cost: parseFloat(row.cost) || 0,
        totalTokens: parseInt(row.totalTokens) || 0,
        calls: parseInt(row.calls) || 0,
      })),
    };
  }

  /**
   * Export token usage as CSV
   */
  async exportTokenUsageAsCSV(query: TokenUsageQueryDto): Promise<string> {
    const records = await this.getTokenUsageList({ ...query, limit: 1000, page: 1 });

    const headers = [
      'Date',
      'User',
      'Provider',
      'Model',
      'Action Type',
      'Input Tokens',
      'Output Tokens',
      'Cost (€)',
      'Latency (ms)',
      'Status',
      'Entity Type',
      'Entity ID',
    ];

    const rows = records.data.map((record) => [
      new Date(record.createdAt).toISOString(),
      record.userName || record.userEmail || record.userId,
      record.provider,
      record.model,
      record.actionType,
      record.inputTokens,
      record.outputTokens,
      record.costEuro.toFixed(6),
      record.latencyMs,
      record.status,
      record.relatedEntityType || '',
      record.relatedEntityId || '',
    ]);

    // Create CSV content
    const csv = [
      headers.map((h) => `"${h}"`).join(','),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n');

    return csv;
  }

  private mapToDto(entity: TokenUsage): TokenUsageDto {
    return {
      id: entity.id,
      userId: entity.userId,
      userEmail: (entity as any).user?.email,
      userName: (entity as any).user?.name,
      provider: entity.provider,
      model: entity.model,
      actionType: entity.actionType,
      inputTokens: entity.inputTokens,
      outputTokens: entity.outputTokens,
      costEuro: parseFloat(entity.costEuro.toString()),
      latencyMs: entity.latencyMs,
      status: entity.status,
      relatedEntityType: entity.relatedEntityType,
      relatedEntityId: entity.relatedEntityId,
      cachedInputTokens: entity.cachedInputTokens,
      isCached: entity.isCached,
      createdAt: entity.createdAt,
    };
  }
}
