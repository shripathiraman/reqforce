import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraTicket, JiraTicketStatus } from './entities/jira-ticket.entity';

/**
 * Jira Deduplication Service
 *
 * Checks each incoming ticket against PostgreSQL (per backend.md Section 4.1, Step 3):
 *   - New ticket → insert with status "new"
 *   - Updated ticket → update fields, set status "updated"
 *   - Unchanged ticket → skip
 */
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

  /**
   * Process a batch of raw Jira issues and deduplicate against DB.
   */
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

      const existing = await this.ticketRepository.findOne({
        where: { jiraKey },
      });

      if (!existing) {
        // New ticket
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
          customFields: extracted.customFields,
          rawContent: issue,
          status: JiraTicketStatus.NEW,
          fetchedAt: new Date(),
          fetchedBy,
        });

        const saved = await this.ticketRepository.save(ticket);
        newTickets.push(saved);

        this.logger.debug(`New ticket: ${jiraKey}`);
      } else {
        // Check if content has changed
        const hasChanged = this.hasContentChanged(existing, issue);

        if (hasChanged) {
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
          existing.customFields = extracted.customFields;
          existing.rawContent = issue;
          existing.fetchedAt = new Date();
          existing.fetchedBy = fetchedBy;

          // Only reset status if ticket isn't already in generation/completed
          if (
            existing.status !== JiraTicketStatus.GENERATING &&
            existing.status !== JiraTicketStatus.COMPLETED
          ) {
            existing.status = JiraTicketStatus.UPDATED;
          }

          const saved = await this.ticketRepository.save(existing);
          updatedTickets.push(saved);

          this.logger.debug(`Updated ticket: ${jiraKey}`);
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

  /**
   * Check if a Jira issue has changed compared to the stored version.
   */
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
      customFields: {
        ...(fields.customfield_10020 ? { sprint: fields.customfield_10020 } : {}),
        ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
      },
    };
  }

  private hasContentChanged(existing: JiraTicket, rawIssue: any): boolean {
    const newSummary = rawIssue.fields?.summary || '';
    const newDescription = rawIssue.fields?.description || '';
    const newStatus = rawIssue.fields?.status?.name || '';
    const newPriority = rawIssue.fields?.priority?.name || '';
    const newIssueType = rawIssue.fields?.issuetype?.name || '';
    const newAssignee = rawIssue.fields?.assignee?.displayName || rawIssue.fields?.assignee?.emailAddress || '';
    const newLabels = JSON.stringify(rawIssue.fields?.labels || []);

    return (
      existing.summary !== newSummary ||
      existing.description !== newDescription ||
      existing.jiraStatus !== newStatus ||
      (existing.priority || '') !== newPriority ||
      (existing.issueType || '') !== newIssueType ||
      (existing.assignee || '') !== newAssignee ||
      JSON.stringify(existing.labels || []) !== newLabels
    );
  }
}
