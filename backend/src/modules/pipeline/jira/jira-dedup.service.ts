import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraTicket, JiraTicketStatus } from './entities/jira-ticket.entity';
import { JiraProject } from './entities/jira-project.entity';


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
    project: JiraProject,
    fetchedBy: string,
    forceReExtract = false,
  ): Promise<DeduplicationResult> {
    const projectId = project.id;

    const newTickets: JiraTicket[] = [];
    const updatedTickets: JiraTicket[] = [];
    let skippedCount = 0;

    for (const issue of rawIssues) {
      const jiraKey = issue.key;
      const jiraId = issue.id;

      const existing = await this.ticketRepository.findOne({ where: { jiraKey } });

      if (!existing) {
        const extracted = this.extractFields(issue, project);

        const ticket = this.ticketRepository.create({
          jiraKey,
          jiraId: String(jiraId),
          projectId,
          summary: issue.fields?.summary || '',
          description: typeof issue.fields?.description === 'object' && issue.fields?.description !== null
            ? JSON.stringify(issue.fields.description)
            : issue.fields?.description || null,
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
        const isContentChange = this.hasContentFieldChanged(existing, issue, project);
        const isMetadataChange = this.hasMetadataChanged(existing, issue);

        if (isContentChange || forceReExtract) {
          const extracted = this.extractFields(issue, project);

          existing.summary = issue.fields?.summary || existing.summary;
          existing.description = typeof issue.fields?.description === 'object' && issue.fields?.description !== null
            ? JSON.stringify(issue.fields.description)
            : issue.fields?.description || existing.description;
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
          existing.labels = Array.isArray(issue.fields?.labels) ? issue.fields.labels : existing.labels;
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

  private extractFields(issue: any, project: JiraProject) {
    const fields = issue.fields || {};
    const assignments = (project.fieldsToExtract || []) as Array<{id: string; role?: string; mapTo?: string}>;

    const getFieldByMapping = (systemCol: string): any => {
      const assignment = assignments.find((a) => a.mapTo === systemCol);
      if (!assignment) return null;
      const id = assignment.id;
      if (fields[id] !== undefined) return fields[id];
      switch (id) {
        case 'acceptanceCriteria': return fields.customfield_10074 || fields.customfield_10109 || fields.customfield_10072;
        case 'storyPoints': return fields.customfield_10016;
        case 'sprint': return fields.customfield_10020;
        case 'comments': return fields.comment;
        default: return null;
      }
    };

    // Acceptance Criteria
    const acRaw = getFieldByMapping('acceptanceCriteria');
    let acceptanceCriteria: string[] | null = null;
    if (acRaw != null) {
      if (Array.isArray(acRaw)) {
        acceptanceCriteria = acRaw.map((v: any) => (typeof v === 'string' ? v : JSON.stringify(v)));
      } else if (typeof acRaw === 'string') {
        acceptanceCriteria = [acRaw];
      } else if (typeof acRaw === 'object') {
        // ADF document or option object
        const text = this.resolveValue(acRaw);
        if (typeof text === 'string') {
          acceptanceCriteria = [text];
        } else {
          acceptanceCriteria = [JSON.stringify(acRaw)];
        }
      }
    }

    // Module — Jira can return: string, {name}, {value}, ["str"], [{name}]
    const moduleRaw = getFieldByMapping('module') || fields.components?.[0]?.name || null;
    let module: string | null = null;
    if (moduleRaw != null) {
      if (typeof moduleRaw === 'string') {
        module = moduleRaw;
      } else if (Array.isArray(moduleRaw) && moduleRaw.length > 0) {
        // Array of strings like ["UserManagement"] or array of objects like [{name: "X"}]
        const first = moduleRaw[0];
        module = typeof first === 'string' ? first : (first?.name || first?.value || JSON.stringify(first));
      } else if (typeof moduleRaw === 'object') {
        module = moduleRaw.name || moduleRaw.value || null;
      }
    }

    // Story Points
    const spRaw = getFieldByMapping('storyPoints') || fields.customfield_10016;
    const spResolved = this.resolveValue(spRaw);
    const storyPoints = spResolved != null ? Number(spResolved) : null;

    return {
      issueType: fields.issuetype?.name || null,
      assignee: fields.assignee?.displayName || fields.assignee?.emailAddress || null,
      reporter: fields.reporter?.displayName || fields.reporter?.emailAddress || null,
      storyPoints,
      labels: Array.isArray(fields.labels) ? fields.labels : null,
      module,
      acceptanceCriteria,
      customFields: {
        ...(fields.customfield_10020 ? { sprint: fields.customfield_10020 } : {}),
        ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
      },
    };
  }


  // Triggers full re-process: title, description, or AC changed
  private hasContentFieldChanged(existing: JiraTicket, rawIssue: any, project: JiraProject): boolean {
    const newSummary = rawIssue.fields?.summary || '';
    const existingSummary = existing.summary || '';
    const rawDesc = rawIssue.fields?.description;
    const newDescription = typeof rawDesc === 'object' && rawDesc !== null
      ? JSON.stringify(rawDesc)
      : rawDesc || '';
    const existingDescription = existing.description || '';

    // Compare raw Jira AC vs raw Jira AC (from stored rawContent) — never compare against
    // ticket.acceptanceCriteria which gets overwritten by LLM-parsed values after parse.
    const newAcRaw = this.getACRaw(rawIssue, project);
    const existingRawIssue = existing.rawContent ? { fields: (existing.rawContent as any).fields } : null;
    const existingAcRaw = existingRawIssue ? this.getACRaw(existingRawIssue, project) : null;
    const newAC = JSON.stringify(Array.isArray(newAcRaw) ? newAcRaw : newAcRaw ? [newAcRaw] : []);
    const existingAC = JSON.stringify(Array.isArray(existingAcRaw) ? existingAcRaw : existingAcRaw ? [existingAcRaw] : []);

    return (
      existingSummary !== newSummary ||
      existingDescription !== newDescription ||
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

  private getACRaw(issue: any, project: JiraProject): any {
    const fields = issue.fields || {};
    const assignments = (project.fieldsToExtract || []) as Array<{
      id: string;
      role?: string;
      mapTo?: string;
    }>;
    const assignment = assignments.find((a) => a.mapTo === 'acceptanceCriteria');
    if (assignment && fields[assignment.id] !== undefined) return fields[assignment.id];
    return null;
  }

  /** Extract a usable text value from a Jira field that may be a string, ADF object, or option object */
  private resolveValue(raw: any): any {
    if (raw == null) return null;
    if (typeof raw === 'string' || typeof raw === 'number') return raw;
    if (Array.isArray(raw)) return raw;
    // Jira option fields: { value: "..." } or { name: "..." }
    if (raw.value !== undefined) return raw.value;
    if (raw.name !== undefined) return raw.name;
    // ADF document — return as-is for further processing
    if (raw.type === 'doc' && raw.content) return raw;
    return raw;
  }
}
