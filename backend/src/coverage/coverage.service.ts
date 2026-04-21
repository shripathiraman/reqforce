import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { TestCase } from '../generator/entities/test-case.entity';
import { TicketCoverage } from './entities/ticket-coverage.entity';
import { ModuleCoverage } from './entities/module-coverage.entity';
import { LlmService } from '../llm/llm.service';
import { LlmActionType } from '../llm/entities/token-usage.entity';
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
  ) {}

  async getSummary(sprintId?: string) {
    const query = this.jiraTicketRepository.createQueryBuilder('ticket')
      .select('ticket.module', 'name')
      .addSelect('COUNT(ticket.id)', 'totalTickets')
      .groupBy('ticket.module');

    if (sprintId) {
      // Assuming sprint_id is a custom field or label for now as it's not in the entity yet
      // But I added it to TicketCoverage. In JiraTicket it might be in customFields.
      // For this implementation, I'll filter by module.
    }

    const modules = await query.getRawMany();
    
    const summary = await Promise.all(modules.map(async (m) => {
      const tickets = await this.jiraTicketRepository.find({ where: { module: m.name } });
      const stats = {
        name: m.name || 'Unassigned',
        totalTickets: parseInt(m.totalTickets),
        coveredCount: 0,
        partialCount: 0,
        missingCount: 0,
        score: 0,
      };

      for (const ticket of tickets) {
        const testCount = await this.testCaseRepository.count({ where: { ticketId: ticket.id } });
        const expected = ticket.acceptanceCriteria?.length || 5; // Default expected
        const score = Math.min((testCount / expected) * 100, 100);

        if (score >= 80) stats.coveredCount++;
        else if (score > 0) stats.partialCount++;
        else stats.missingCount++;
        
        stats.score += score;
      }

      stats.score = stats.totalTickets > 0 ? Math.round(stats.score / stats.totalTickets) : 0;
      return stats;
    }));

    return { modules: summary };
  }

  async getTickets(filters: { sprint?: string; module?: string; status?: string }) {
    const query = this.jiraTicketRepository.createQueryBuilder('ticket');

    if (filters.module) {
      query.andWhere('ticket.module = :module', { module: filters.module });
    }

    const tickets = await query.getMany();
    
    return Promise.all(tickets.map(async (ticket) => {
      const testCases = await this.testCaseRepository.find({ where: { ticketId: ticket.id } });
      const testCount = testCases.length;
      const expectedCount = ticket.acceptanceCriteria?.length || 5;
      const score = Math.min((testCount / expectedCount) * 100, 100);
      
      let status = 'missing';
      if (score >= 80) status = 'covered';
      else if (score > 0) status = 'partial';

      // Check if we have an existing gap analysis
      const existingCoverage = await this.ticketCoverageRepository.findOne({ where: { ticketId: ticket.jiraKey } });

      return {
        ticketId: ticket.jiraKey,
        title: ticket.summary,
        priority: ticket.priority,
        module: ticket.module,
        testCount,
        expectedCount,
        score,
        status,
        gaps: existingCoverage?.gapAnalysis || null,
      };
    }));
  }

  async getGapAnalysis(ticketId: string, userId: string, userRole: string) {
    const ticket = await this.jiraTicketRepository.findOne({ where: { jiraKey: ticketId } });
    if (!ticket) throw new Error('Ticket not found');

    const testCases = await this.testCaseRepository.find({ where: { ticketId: ticket.id } });
    
    const prompt = `
      Analyze this Jira requirement and its existing test cases to identify coverage gaps.
      
      Requirement: ${ticket.summary}
      Description: ${ticket.description || 'No description provided'}
      Acceptance Criteria: ${ticket.acceptanceCriteria?.join(', ') || 'None'}
      
      Existing Test Cases:
      ${testCases.map(tc => `- ${tc.title} (${tc.type})`).join('\n')}
      
      Return a JSON object with:
      {
        "missingCriteria": ["list of ACs not covered"],
        "missingEdgeCases": ["list of edge cases not thought of"],
        "missingNFR": ["missing non-functional tests like performance, security"],
        "riskLevel": "high" | "medium" | "low"
      }
    `;

    const result = await this.llmService.generateStructured(
      prompt,
      GapAnalysisSchema,
      { 
        maxTokens: 1000, 
        temperature: 0.1,
        systemPrompt: 'You are a senior QA engineer specialized in requirement coverage analysis. You output precise JSON gap reports.'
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
