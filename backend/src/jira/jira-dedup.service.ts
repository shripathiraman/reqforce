import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraTicket, JiraTicketStatus } from './entities/jira-ticket.entity';

export interface DeduplicationResult {
  newTickets: JiraTicket[];
  updatedTickets: JiraTicket[];
  skippedCount: number;
}

@Injectable()
export class JiraDedupService {
  private readonly logger = new Logger(JiraDedupService.name);

  constructor(
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
  ) {}

  async deduplicate(
    rawIssues: any[],
    projectId: string,
    fetchedBy: string,
  ): Promise<DeduplicationResult> {
    const newTickets: JiraTicket[] = [];
    const updatedTickets: JiraTicket[] = [];
    let skippedCount = 0;

    for (const issue of rawIssues) {
      const jiraKey = issue.key;
      const jiraId = issue.id;

      const existing = await this.ticketRepository.findOne({ where: { jiraKey } });

      if (!existing) {
        const extracted = this.extractFields(issue);
        const ticket = this.ticketRepository.create({
          jiraKey,
          jiraId: String(jiraId),
          projectId,
          summary: issue.fields?.summary || '',
          description: issue.fields?.description || null,
          jiraStatus: issue.fields?.status?.name || null,
          priority: issue.fields?.priority?.name || null,
          issueType: extracted.issueType,
          assignee: extracted.assignee,
          reporter: extracted.reporter,
          storyPoints: extracted.storyPoints,
          labels: extracted.labels,
          module: extracted.module,
          acceptanceCriteria: extracted.acceptanceCriteria,
          customFields: extracted.customFields,
          rawContent: issue,
          status: JiraTicketStatus.READY_FOR_PARSING,
          fetchedAt: new Date(),
          fetchedBy,
          parseRetryCount: 0,
          scoreRetryCount: 0,
        });

        const saved = await this.ticketRepository.save(ticket);
        newTickets.push(saved);
        this.logger.debug(`New ticket: ${jiraKey}`);
      } else {
        const isContentChange = this.hasContentFieldChanged(existing, issue);
        const isMetadataChange = this.hasMetadataChanged(existing, issue);

        if (isContentChange) {
          const extracted = this.extractFields(issue);
          existing.summary = issue.fields?.summary || existing.summary;
          existing.description = issue.fields?.description || existing.description;
          existing.jiraStatus = issue.fields?.status?.name || existing.jiraStatus;
          existing.priority = issue.fields?.priority?.name || existing.priority;
          existing.issueType = extracted.issueType;
          existing.assignee = extracted.assignee;
          existing.reporter = extracted.reporter;
          existing.storyPoints = extracted.storyPoints;
          existing.labels = extracted.labels;
          existing.module = extracted.module ?? existing.module;
          existing.acceptanceCriteria = extracted.acceptanceCriteria ?? existing.acceptanceCriteria;
          existing.customFields = extracted.customFields;
          existing.rawContent = issue;
          existing.fetchedAt = new Date();
          existing.fetchedBy = fetchedBy;

          // Only reset parse state if ticket is not actively generating
          if (existing.status !== JiraTicketStatus.GENERATING) {
            existing.parsedFields = null;
            existing.requirementScore = null;
            existing.requirementScorePct = null;
            existing.requirementEvaluation = null;
            existing.parseRetryCount = 0;
            existing.scoreRetryCount = 0;
            existing.contentChangedAt = new Date();
            existing.status = JiraTicketStatus.READY_FOR_PARSING;
          }
          // If GENERATING: fields updated silently, status untouched

          const saved = await this.ticketRepository.save(existing);
          updatedTickets.push(saved);
          this.logger.debug(`Content-changed ticket: ${jiraKey}`);
        } else if (isMetadataChange) {
          existing.jiraStatus = issue.fields?.status?.name || existing.jiraStatus;
          existing.priority = issue.fields?.priority?.name || existing.priority;
          existing.assignee =
            issue.fields?.assignee?.displayName ||
            issue.fields?.assignee?.emailAddress ||
            existing.assignee;
          existing.labels = issue.fields?.labels?.length ? issue.fields.labels : existing.labels;
          existing.fetchedAt = new Date();
          existing.fetchedBy = fetchedBy;

          await this.ticketRepository.save(existing);
          this.logger.debug(`Metadata-only update: ${jiraKey}`);
          // Not counted as updatedTickets — no reprocessing needed
          skippedCount++;
        } else {
          skippedCount++;
        }
      }
    }

    this.logger.log({
      message: 'Deduplication complete',
      new: newTickets.length,
      updated: updatedTickets.length,
      skipped: skippedCount,
    });

    return { newTickets, updatedTickets, skippedCount };
  }

  private extractFields(issue: any) {
    const fields = issue.fields || {};
    const acRaw = fields.customfield_10074 || fields.customfield_10109;
    const acceptanceCriteria = Array.isArray(acRaw)
      ? acRaw.map((v: any) => (typeof v === 'string' ? v : JSON.stringify(v)))
      : typeof acRaw === 'string'
        ? [acRaw]
        : null;

    return {
      issueType: fields.issuetype?.name || null,
      assignee: fields.assignee?.displayName || fields.assignee?.emailAddress || null,
      reporter: fields.reporter?.displayName || fields.reporter?.emailAddress || null,
      storyPoints: fields.customfield_10016 != null ? Number(fields.customfield_10016) : null,
      labels: Array.isArray(fields.labels) && fields.labels.length > 0 ? fields.labels : null,
      module: fields.components?.[0]?.name || null,
      acceptanceCriteria,
      customFields: {
        ...(fields.customfield_10020 ? { sprint: fields.customfield_10020 } : {}),
        ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
      },
    };
  }

  // Triggers full re-process: title, description, or AC changed
  private hasContentFieldChanged(existing: JiraTicket, rawIssue: any): boolean {
    const newSummary = rawIssue.fields?.summary || '';
    const newDescription = rawIssue.fields?.description || '';
    const acRaw = rawIssue.fields?.customfield_10074 || rawIssue.fields?.customfield_10109;
    const newAC = JSON.stringify(
      Array.isArray(acRaw) ? acRaw : acRaw ? [acRaw] : [],
    );
    const existingAC = JSON.stringify(existing.acceptanceCriteria || []);
    return (
      existing.summary !== newSummary ||
      existing.description !== newDescription ||
      existingAC !== newAC
    );
  }

  // Metadata only — no re-process
  private hasMetadataChanged(existing: JiraTicket, rawIssue: any): boolean {
    const newStatus = rawIssue.fields?.status?.name || '';
    const newPriority = rawIssue.fields?.priority?.name || '';
    const newAssignee =
      rawIssue.fields?.assignee?.displayName ||
      rawIssue.fields?.assignee?.emailAddress ||
      '';
    const newLabels = JSON.stringify(rawIssue.fields?.labels || []);
    return (
      existing.jiraStatus !== newStatus ||
      (existing.priority || '') !== newPriority ||
      (existing.assignee || '') !== newAssignee ||
      JSON.stringify(existing.labels || []) !== newLabels
    );
  }
}
