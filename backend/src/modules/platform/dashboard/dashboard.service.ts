import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TestCase, TestCaseStatus, TestCaseType, TestCasePriority } from '../../pipeline/generator/entities/test-case.entity';
import { GenerationJob, GenerationJobStatus } from '../../pipeline/generator/entities/generation-job.entity';
import { JiraTicket, JiraTicketStatus } from '../../pipeline/jira/entities/jira-ticket.entity';
import { ExportJob, ExportJobStatus } from '../../workspace/export/entities/export-job.entity';
import { AuditLog } from '../../../infrastructure/audit/entities/audit-log.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { TokenTrackerService } from '../llm/token-tracker.service';
import { SettingsService } from '../settings/settings.service';
import type { BudgetStats } from '../../../common/interfaces/budget-settings.interface';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(GenerationJob)
    private readonly generationJobRepository: Repository<GenerationJob>,
    @InjectRepository(JiraTicket)
    private readonly jiraTicketRepository: Repository<JiraTicket>,
    @InjectRepository(ExportJob)
    private readonly exportJobRepository: Repository<ExportJob>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly tokenTracker: TokenTrackerService,
    private readonly settingsService: SettingsService,
  ) {}

  private async getDashboardBudgetStats(): Promise<BudgetStats> {
    const settings = await this.settingsService.getBudgetSettings();
    const monthlyLimit = Number(settings?.monthlyBudgetEur ?? settings?.monthlyBudgetEuro ?? 25);
    const alertThreshold = Number(settings?.alertThresholdPercent ?? 80);
    const spent = Number(await this.tokenTracker.getMonthlyTotalCost());
    const percentage = monthlyLimit > 0 ? (spent / monthlyLimit) * 100 : 0;

    return {
      spent,
      monthlyLimit,
      percentage,
      alertThreshold,
      currency: 'EUR',
    };
  }

  /**
   * Get all dashboard metrics in a single call.
   */
  async getDashboardMetrics() {
    const [testCaseStats, generationStats, ticketStats, budgetStats, usageStats] =
      await Promise.all([
        this.getTestCaseStats(),
        this.getGenerationStats(),
        this.getTicketStats(),
        this.getDashboardBudgetStats(),
        this.tokenTracker.getUsageStats('monthly'),
      ]);

    return {
      testCases: testCaseStats,
      generation: generationStats,
      tickets: ticketStats,
      budget: {
        monthlyBudget: budgetStats.monthlyLimit,
        monthlyLimit: budgetStats.monthlyLimit,
        monthlyUsed: budgetStats.spent,
        spent: budgetStats.spent,
        usagePercentage: budgetStats.percentage,
        percentage: budgetStats.percentage,
        alertThreshold: budgetStats.alertThreshold,
        currency: budgetStats.currency,
      },
      tokenUsage: usageStats,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * KPI summary — compact aggregation for the top KPI row.
   */
  async getSummary() {
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const [
      totalTickets,
      ticketsThisWeek,
      totalTestCases,
      pendingReview,
      approved,
      rejected,
      generationQueued,
      generationProcessing,
      generationCompleted,
      generationFailed,
      budgetStats,
    ] = await Promise.all([
      this.jiraTicketRepository.count(),
      this.jiraTicketRepository
        .createQueryBuilder('t')
        .where('t.created_at >= :start', { start: startOfWeek })
        .getCount(),
      this.testCaseRepository.count(),
      this.testCaseRepository.count({ where: { status: TestCaseStatus.PENDING_REVIEW } }),
      this.testCaseRepository.count({ where: { status: TestCaseStatus.APPROVED } }),
      this.testCaseRepository.count({ where: { status: TestCaseStatus.REJECTED } }),
      this.generationJobRepository.count({ where: { status: GenerationJobStatus.QUEUED } }),
      this.generationJobRepository.count({ where: { status: GenerationJobStatus.PROCESSING } }),
      this.generationJobRepository.count({ where: { status: GenerationJobStatus.COMPLETED } }),
      this.generationJobRepository.count({ where: { status: GenerationJobStatus.FAILED } }),
      this.getDashboardBudgetStats(),
    ]);

    const reviewed = approved + rejected;
    const approvalRate = reviewed > 0 ? Math.round((approved / reviewed) * 10000) / 100 : 0;

    return {
      ticketsFetched: { total: totalTickets, thisWeek: ticketsThisWeek },
      testCasesGenerated: { total: totalTestCases, pendingReview },
      approvalRate: { approved, rejected, percentApproved: approvalRate },
      budget: budgetStats,
      budgetUsage: {
        spent: budgetStats.spent,
        limit: budgetStats.monthlyLimit,
        percentUsed: budgetStats.percentage,
        currency: budgetStats.currency,
      },
      pipeline: {
        queued: generationQueued,
        processing: generationProcessing,
        completed: generationCompleted,
        failed: generationFailed,
      },
    };
  }

  /**
   * Recent activity feed from audit logs.
   */
  async getActivity(limit = 20) {
    const logs = await this.auditLogRepository
      .createQueryBuilder('a')
      .select([
        'a.id',
        'a.userId',
        'a.actionType',
        'a.entityType',
        'a.entityId',
        'a.createdAt',
      ])
      .orderBy('a.created_at', 'DESC')
      .limit(limit)
      .getMany();

    return logs.map((log) => ({
      id: log.id,
      userId: log.userId,
      action: log.actionType,
      entityType: log.entityType,
      entityId: log.entityId,
      timestamp: log.createdAt.toISOString(),
    }));
  }

  /**
   * Queue health — generation job pipeline state.
   */
  async getQueueHealth() {
    const byStatus = await this.generationJobRepository
      .createQueryBuilder('j')
      .select('j.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('j.status')
      .getRawMany();

    const avgDuration = await this.generationJobRepository
      .createQueryBuilder('j')
      .select('AVG(EXTRACT(EPOCH FROM (j.completed_at - j.started_at)))', 'avgSeconds')
      .where('j.status = :status', { status: GenerationJobStatus.COMPLETED })
      .andWhere('j.started_at IS NOT NULL')
      .andWhere('j.completed_at IS NOT NULL')
      .getRawOne();

    // Recent failures (last 24h)
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);

    const recentFailures = await this.generationJobRepository
      .createQueryBuilder('j')
      .select(['j.id', 'j.ticketId', 'j.errorMessage', 'j.createdAt'])
      .where('j.status = :status', { status: GenerationJobStatus.FAILED })
      .andWhere('j.created_at >= :since', { since: oneDayAgo })
      .orderBy('j.created_at', 'DESC')
      .limit(5)
      .getMany();

    const statusMap = this.mapCounts(byStatus, 'status');

    return {
      queued: statusMap[GenerationJobStatus.QUEUED] || 0,
      processing: statusMap[GenerationJobStatus.PROCESSING] || 0,
      completed: statusMap[GenerationJobStatus.COMPLETED] || 0,
      failed: statusMap[GenerationJobStatus.FAILED] || 0,
      cancelled: statusMap[GenerationJobStatus.CANCELLED] || 0,
      averageDurationSeconds: parseFloat(avgDuration?.avgSeconds || '0'),
      recentFailures: recentFailures.map((f) => ({
        id: f.id,
        ticketId: f.ticketId,
        error: f.errorMessage,
        createdAt: f.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Recent test cases — latest generated test cases.
   */
  async getRecentTestCases(limit = 10) {
    const cases = await this.testCaseRepository
      .createQueryBuilder('tc')
      .select([
        'tc.id',
        'tc.testCaseId',
        'tc.ticketId',
        'tc.title',
        'tc.module',
        'tc.type',
        'tc.priority',
        'tc.status',
        'tc.createdAt',
      ])
      .orderBy('tc.created_at', 'DESC')
      .limit(limit)
      .getMany();

    return cases.map((tc) => ({
      id: tc.id,
      testCaseId: tc.testCaseId,
      ticketId: tc.ticketId,
      title: tc.title,
      module: tc.module,
      type: tc.type,
      priority: tc.priority,
      status: tc.status,
      createdAt: tc.createdAt.toISOString(),
    }));
  }

  /**
   * Export status — recent export jobs.
   */
  async getExportStatus(limit = 10) {
    const jobs = await this.exportJobRepository
      .createQueryBuilder('e')
      .select([
        'e.id',
        'e.format',
        'e.status',
        'e.testCaseCount',
        'e.fileName',
        'e.errorMessage',
        'e.completedAt',
        'e.createdAt',
      ])
      .orderBy('e.created_at', 'DESC')
      .limit(limit)
      .getMany();

    const statusCounts = await this.exportJobRepository
      .createQueryBuilder('e')
      .select('e.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('e.status')
      .getRawMany();

    const statusMap = this.mapCounts(statusCounts, 'status');

    return {
      recent: jobs.map((j) => ({
        id: j.id,
        format: j.format,
        status: j.status,
        testCaseCount: j.testCaseCount,
        fileName: j.fileName,
        errorMessage: j.errorMessage,
        completedAt: j.completedAt?.toISOString() ?? null,
        createdAt: j.createdAt.toISOString(),
      })),
      totals: {
        completed: statusMap[ExportJobStatus.COMPLETED] || 0,
        failed: statusMap[ExportJobStatus.FAILED] || 0,
        queued: statusMap[ExportJobStatus.QUEUED] || 0,
        processing: statusMap[ExportJobStatus.PROCESSING] || 0,
      },
    };
  }

  /**
   * Token usage trend — daily breakdown for charts.
   */
  async getTokenUsageTrend(days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const dailyUsage = await this.testCaseRepository.manager.query(
      `SELECT
        DATE(tu.created_at) as date,
        COALESCE(SUM(tu.input_tokens), 0)::int as "inputTokens",
        COALESCE(SUM(tu.output_tokens), 0)::int as "outputTokens",
        COALESCE(SUM(tu.cost_euro), 0)::float as "costEur"
      FROM token_usage tu
      WHERE tu.created_at >= $1
        AND tu.status = 'success'
      GROUP BY DATE(tu.created_at)
      ORDER BY date ASC`,
      [startDate],
    );

    return dailyUsage.map((row: any) => ({
      date: row.date,
      inputTokens: Number(row.inputTokens),
      outputTokens: Number(row.outputTokens),
      costEur: Number(row.costEur),
    }));
  }

  /**
   * Test case aggregation: counts by status, type, and priority.
   */
  async getTestCaseStats() {
    const total = await this.testCaseRepository.count();

    const byStatus = await this.testCaseRepository
      .createQueryBuilder('tc')
      .select('tc.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('tc.status')
      .getRawMany();

    const byType = await this.testCaseRepository
      .createQueryBuilder('tc')
      .select('tc.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('tc.type')
      .getRawMany();

    const byPriority = await this.testCaseRepository
      .createQueryBuilder('tc')
      .select('tc.priority', 'priority')
      .addSelect('COUNT(*)', 'count')
      .groupBy('tc.priority')
      .getRawMany();

    const approved = await this.testCaseRepository.count({ where: { status: TestCaseStatus.APPROVED } });
    const rejected = await this.testCaseRepository.count({ where: { status: TestCaseStatus.REJECTED } });
    const reviewed = approved + rejected;
    const approvalRate = reviewed > 0 ? (approved / reviewed) * 100 : 0;

    return {
      total,
      byStatus: this.mapCounts(byStatus, 'status'),
      byType: this.mapCounts(byType, 'type'),
      byPriority: this.mapCounts(byPriority, 'priority'),
      approvalRate: Math.round(approvalRate * 100) / 100,
    };
  }

  /**
   * Generation job stats: active, completed, failed, average duration.
   */
  async getGenerationStats() {
    const total = await this.generationJobRepository.count();

    const byStatus = await this.generationJobRepository
      .createQueryBuilder('j')
      .select('j.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('j.status')
      .getRawMany();

    const avgDuration = await this.generationJobRepository
      .createQueryBuilder('j')
      .select('AVG(EXTRACT(EPOCH FROM (j.completed_at - j.started_at)))', 'avgSeconds')
      .where('j.status = :status', { status: GenerationJobStatus.COMPLETED })
      .andWhere('j.started_at IS NOT NULL')
      .andWhere('j.completed_at IS NOT NULL')
      .getRawOne();

    return {
      total,
      byStatus: this.mapCounts(byStatus, 'status'),
      averageDurationSeconds: parseFloat(avgDuration?.avgSeconds || '0'),
    };
  }

  /**
   * Jira ticket stats: total, by status, modules.
   */
  async getTicketStats() {
    const total = await this.jiraTicketRepository.count();

    const byStatus = await this.jiraTicketRepository
      .createQueryBuilder('t')
      .select('t.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('t.status')
      .getRawMany();

    const modules = await this.jiraTicketRepository
      .createQueryBuilder('t')
      .select('t.module', 'module')
      .addSelect('COUNT(*)', 'count')
      .where('t.module IS NOT NULL')
      .groupBy('t.module')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    return {
      total,
      byStatus: this.mapCounts(byStatus, 'status'),
      topModules: modules.map((m) => ({
        module: m.module,
        count: parseInt(m.count, 10),
      })),
    };
  }

  private mapCounts(rows: any[], key: string): Record<string, number> {
    const result: Record<string, number> = {};
    for (const row of rows) {
      result[row[key]] = parseInt(row.count, 10);
    }
    return result;
  }
}
