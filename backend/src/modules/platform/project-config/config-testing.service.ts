import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { JiraTicket } from '../../pipeline/jira/entities/jira-ticket.entity';
import { ScoringRule } from '../../workspace/templates/entities/template.entity';
import {
  runConfigurableRuleEngine,
  ConfigurableRuleInput,
} from '../../workspace/templates/configurable-rule-engine';
import { ConfigTestResultDto } from './dto/project-config-response.dto';

@Injectable()
export class ConfigTestingService {
  private readonly logger = new Logger(ConfigTestingService.name);

  constructor(
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
  ) {}

  /**
   * Dry-run a set of proposed rules against the last N scored tickets in a project.
   * Returns side-by-side old vs new rule scores — no LLM calls, no DB writes.
   */
  async testRules(
    projectId: string,
    proposedRules: ScoringRule[],
    limit = 10,
  ): Promise<ConfigTestResultDto[]> {
    const tickets = await this.ticketRepository.find({
      where: {
        projectId,
        requirementScore: Not(IsNull()),
      },
      order: { requirementScoredAt: 'DESC' },
      take: limit,
      select: [
        'id',
        'jiraKey',
        'summary',
        'description',
        'acceptanceCriteria',
        'requirementScore',
      ],
    });

    this.logger.debug(
      `Testing ${proposedRules.length} rules against ${tickets.length} recent tickets for project ${projectId}`,
    );

    return tickets.map(ticket => {
      const input: ConfigurableRuleInput = {
        title: ticket.summary ?? '',
        businessValue: ticket.description ?? '',
        acceptanceCriteria: ticket.acceptanceCriteria ?? [],
        constraints: [],
      };

      const result = runConfigurableRuleEngine(proposedRules, input);
      const oldScore = ticket.requirementScore ?? 0;

      return {
        ticketKey: ticket.jiraKey,
        summary: ticket.summary ?? '',
        oldScore,
        newRuleScore: result.score,
        delta: result.score - oldScore,
        changed: result.score !== oldScore,
        firedRules: result.firedRules.map(r => `${r.name} (+${r.points})`),
      };
    });
  }
}
