import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JiraTicket } from '../../pipeline/jira/entities/jira-ticket.entity';
import { TestCase } from '../../pipeline/generator/entities/test-case.entity';
import { TicketCoverage } from './entities/ticket-coverage.entity';
import { ModuleCoverage } from './entities/module-coverage.entity';
import { LlmService } from '../../platform/llm/llm.service';
import { LlmActionType } from '../../platform/llm/entities/token-usage.entity';
import { SettingsService } from '../../platform/settings/settings.service';
import type { LlmConfig } from '../../../config/llm.config';
import { z } from 'zod';

const GapAnalysisSchema = z.object({
  missingCriteria: z.array(z.string()),
  missingEdgeCases: z.array(z.string()),
  missingNFR: z.array(z.string()),
  riskLevel: z.enum(['high', 'medium', 'low']),
});

@Injectable()
export class CoverageService {
  private readonly logger = new Logger(CoverageService.name);

  constructor(
    @InjectRepository(JiraTicket)
    private readonly jiraTicketRepository: Repository<JiraTicket>,
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(TicketCoverage)
    private readonly ticketCoverageRepository: Repository<TicketCoverage>,
    @InjectRepository(ModuleCoverage)
    private readonly moduleCoverageRepository: Repository<ModuleCoverage>,
    private readonly llmService: LlmService,
    private readonly configService: ConfigService,
    private readonly settingsService: SettingsService,
  ) {}

  async getSummary(sprintId?: string) {
    const ticketQuery = this.jiraTicketRepository.createQueryBuilder('ticket')
      .select(['ticket.id', 'ticket.module', 'ticket.acceptanceCriteria']);

    if (sprintId) {
      ticketQuery.andWhere('ticket.sprintId = :sprintId', { sprintId });
    }

    const allTickets = await ticketQuery.getMany();
    if (allTickets.length === 0) return { modules: [] };

    const testCountRows = await this.testCaseRepository.createQueryBuilder('tc')
      .select('tc.ticketId', 'ticketId')
      .addSelect('COUNT(tc.id)', 'count')
      .where('tc.ticketId IN (:...ids)', { ids: allTickets.map(t => t.id) })
      .groupBy('tc.ticketId')
      .getRawMany();

    const testCountMap = new Map<string, number>(
      testCountRows.map(r => [r.ticketId, parseInt(r.count)]),
    );

    const moduleMap = new Map<string, { name: string; totalTickets: number; coveredCount: number; partialCount: number; missingCount: number; score: number }>();

    for (const ticket of allTickets) {
      const moduleName = ticket.module || 'Unassigned';
      if (!moduleMap.has(moduleName)) {
        moduleMap.set(moduleName, { name: moduleName, totalTickets: 0, coveredCount: 0, partialCount: 0, missingCount: 0, score: 0 });
      }
      const stats = moduleMap.get(moduleName)!;
      stats.totalTickets++;

      const testCount = testCountMap.get(ticket.id) ?? 0;
      const expected = ticket.acceptanceCriteria?.length || 5;
      const score = Math.min((testCount / expected) * 100, 100);

      if (score >= 80) stats.coveredCount++;
      else if (score > 0) stats.partialCount++;
      else stats.missingCount++;
      stats.score += score;
    }

    const summary = Array.from(moduleMap.values()).map(s => ({
      ...s,
      score: s.totalTickets > 0 ? Math.round(s.score / s.totalTickets) : 0,
    }));

    return { modules: summary };
  }

  async getTickets(filters: { sprint?: string; module?: string; status?: string }) {
    const query = this.jiraTicketRepository.createQueryBuilder('ticket');

    if (filters.module) {
      query.andWhere('ticket.module = :module', { module: filters.module });
    }

    if (filters.sprint) {
      query.andWhere('ticket.sprintId = :sprint', { sprint: filters.sprint });
    }

    const coverageStatuses = ['covered', 'partial', 'missing'];
    const isCoverageStatusFilter = filters.status && coverageStatuses.includes(filters.status);

    if (filters.status && !isCoverageStatusFilter) {
      query.andWhere('ticket.status = :status', { status: filters.status });
    }

    const tickets = await query.getMany();
    if (tickets.length === 0) return [];

    const ticketIds = tickets.map(t => t.id);
    const jiraKeys = tickets.map(t => t.jiraKey);

    const [testCountRows, coverageRecords] = await Promise.all([
      this.testCaseRepository.createQueryBuilder('tc')
        .select('tc.ticketId', 'ticketId')
        .addSelect('COUNT(tc.id)', 'count')
        .where('tc.ticketId IN (:...ids)', { ids: ticketIds })
        .groupBy('tc.ticketId')
        .getRawMany(),
      this.ticketCoverageRepository.find({ where: { ticketId: In(jiraKeys) } }),
    ]);

    const testCountMap = new Map<string, number>(
      testCountRows.map(r => [r.ticketId, parseInt(r.count)]),
    );
    const coverageMap = new Map<string, TicketCoverage>(
      coverageRecords.map(c => [c.ticketId, c]),
    );

    const results = tickets.map(ticket => {
      const testCount = testCountMap.get(ticket.id) ?? 0;
      const expectedCount = ticket.acceptanceCriteria?.length || 5;
      const score = Math.min((testCount / expectedCount) * 100, 100);

      let status = 'missing';
      if (score >= 80) status = 'covered';
      else if (score > 0) status = 'partial';

      return {
        ticketId: ticket.jiraKey,
        title: ticket.summary,
        priority: ticket.priority,
        module: ticket.module,
        testCount,
        expectedCount,
        score,
        status,
        gaps: coverageMap.get(ticket.jiraKey)?.gapAnalysis || null,
      };
    });

    if (isCoverageStatusFilter) {
      return results.filter(r => r.status === filters.status);
    }

    return results;
  }

  async getGapAnalysis(ticketId: string, userId: string, userRole: string) {
    const ticket = await this.jiraTicketRepository.findOne({ where: { jiraKey: ticketId } });
    if (!ticket) throw new Error('Ticket not found');

    const testCases = await this.testCaseRepository.find({ where: { ticketId: ticket.id } });
    
    const prompt = `
      Analyze this Jira requirement and its existing test cases to identify coverage gaps.

      <requirement>${ticket.summary}</requirement>
      <description>${ticket.description || 'None'}</description>
      <acceptance_criteria>${ticket.acceptanceCriteria?.join('\n') || 'None'}</acceptance_criteria>
      <existing_test_cases>
      ${testCases.map(tc => `- ${tc.title} (${tc.type})`).join('\n') || 'None'}
      </existing_test_cases>

      Return a JSON object with:
      {
        "missingCriteria": ["list of ACs not covered"],
        "missingEdgeCases": ["list of edge cases not thought of"],
        "missingNFR": ["missing non-functional tests like performance, security"],
        "riskLevel": "high" | "medium" | "low"
      }
    `;

    const llmSettings = await this.settingsService.getLlmSettings();
    const wf = (llmSettings as unknown as LlmConfig).smartHelper;

    const result = await this.llmService.generateStructured(
      prompt,
      GapAnalysisSchema,
      {
        maxTokens: wf?.maxTokens ?? 1000,
        temperature: wf?.temperature ?? 0.1,
        systemPrompt: 'You are a senior QA engineer specialized in requirement coverage analysis. You output precise JSON gap reports.',
        timeoutMs: wf?.timeoutMs ?? 30000,
      },
      { userId, userRole, actionType: LlmActionType.COVERAGE_ANALYSIS }
    );

    // Persist or update coverage
    let coverage = await this.ticketCoverageRepository.findOne({ where: { ticketId } });
    if (!coverage) {
      coverage = this.ticketCoverageRepository.create({
        ticketId,
        ticketTitle: ticket.summary,
        module: ticket.module,
        priority: ticket.priority,
        gapAnalysis: result.data,
        coverageScore: Math.min((testCases.length / (ticket.acceptanceCriteria?.length || 5)) * 100, 100),
        coverageStatus: testCases.length > 0 ? 'partial' : 'missing',
      });
    } else {
      coverage.gapAnalysis = result.data;
      coverage.lastComputedAt = new Date();
    }
    await this.ticketCoverageRepository.save(coverage);

    return result.data;
  }
}
