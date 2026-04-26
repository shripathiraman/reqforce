import { Injectable, Logger, NotFoundException, BadRequestException, Inject, forwardRef, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JiraProject } from './entities/jira-project.entity';
import { JiraTicket } from './entities/jira-ticket.entity';
import { UpdateJiraSyncConfigDto } from './dto/update-jira-sync-config.dto';
import { JiraDedupService } from './jira-dedup.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { RequirementScoringService } from '../requirement-scoring/requirement-scoring.service';
import { SettingsService } from '../settings/settings.service';
import { ProjectConfigResponseDto } from './dto/project-config.dto';
import { normalizeFieldAssignments } from './interfaces/field-assignment.interface';
import { PARSER_SYSTEM_PROMPT } from '../parser/parser-prompt.template';

@Injectable()
export class JiraSyncService {
  private readonly logger = new Logger(JiraSyncService.name);

  constructor(
    @InjectRepository(JiraProject)
    private readonly projectRepository: Repository<JiraProject>,
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
    private readonly dedupService: JiraDedupService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    private readonly settingsService: SettingsService,
    @Optional()
    @Inject(forwardRef(() => RequirementScoringService))
    private readonly requirementScoringService: RequirementScoringService | null,
  ) {}

  private async resolveJiraCreds(userId: string): Promise<{ email: string; token: string; jiraBaseUrl: string }> {
    // Prefer workspace service account; fall back to per-user token
    const workspace = await this.settingsService.getJiraWorkspaceCredentials();
    if (workspace) {
      return { email: workspace.email, token: workspace.token, jiraBaseUrl: workspace.jiraBaseUrl };
    }
    const userCreds = await this.usersService.getDecryptedJiraToken(userId);
    if (!userCreds) throw new BadRequestException('No Jira credentials configured. Set up a workspace service account in Settings → Jira, or configure a personal token in your Profile.');
    const jiraBaseUrl = this.configService.get<string>('jira.baseUrl', '');
    return { email: userCreds.email, token: userCreds.token, jiraBaseUrl };
  }

  async getProjectSyncConfig(projectKey: string): Promise<JiraProject> {
    const upper = projectKey.toUpperCase();
    const project = await this.projectRepository.findOne({ where: { projectKey: upper } });
    if (!project) {
      throw new NotFoundException(`Project ${upper} not found`);
    }
    return project;
  }

  async updateProjectSyncConfig(projectKey: string, dto: UpdateJiraSyncConfigDto): Promise<JiraProject> {
    const upper = projectKey.toUpperCase();

    const project = await this.projectRepository.findOne({ where: { projectKey: upper } });
    if (!project) {
      throw new NotFoundException(`Project ${upper} not found`);
    }

    if (dto.issueTypes !== undefined) project.allowedIssueTypes = dto.issueTypes;
    if (dto.statusTriggers !== undefined) project.triggerStatuses = dto.statusTriggers;
    if (dto.syncMode !== undefined) project.syncMode = dto.syncMode;
    if (dto.fieldsToExtract !== undefined) project.fieldsToExtract = dto.fieldsToExtract;
    if (dto.conditions !== undefined) project.conditions = dto.conditions;

    return this.projectRepository.save(project);
  }

  async syncTickets(
    userId: string,
    userRole: string,
    projectKeys?: string[],
    fullSync?: boolean,
  ): Promise<{ synced: number; projects: string[]; errors: { projectKey: string; error: string }[] }> {
    let projects: JiraProject[];

    if (projectKeys && projectKeys.length > 0) {
      projects = await this.projectRepository
        .createQueryBuilder('p')
        .where('p.project_key IN (:...keys)', { keys: projectKeys })
        .getMany();
    } else {
      projects = await this.projectRepository.find();
    }

    if (projects.length === 0) {
      throw new BadRequestException('No projects configured for syncing');
    }

    const jiraCreds = await this.resolveJiraCreds(userId);

    let totalSynced = 0;
    const syncedProjects: string[] = [];
    const errors: { projectKey: string; error: string }[] = [];

    this.logger.log(`Starting sync for ${projects.length} project(s)`);

    for (const project of projects) {
      try {
        const config = await this.getProjectSyncConfig(project.projectKey);
        const projectUrl = jiraCreds.jiraBaseUrl;
        
        // Automatically upgrade to full sync if no tickets exist for this project
        const ticketCount = await this.ticketRepository.count({ where: { projectId: project.id } });
        const effectiveFullSync = fullSync ?? ticketCount === 0;

        const issues = await this.fetchJiraIssues(
          project.projectKey,
          projectUrl,
          jiraCreds.email,
          jiraCreds.token,
          config,
          effectiveFullSync,
        );

        this.logger.debug(`Fetched ${issues.length} issues for ${project.projectKey}`);

        const result = await this.dedupService.deduplicate(issues, project.id, userId);

        totalSynced += result.newTickets.length + result.updatedTickets.length;
        syncedProjects.push(project.projectKey);

        if (this.requirementScoringService) {
          const toScore = [...result.newTickets, ...result.updatedTickets]
            .filter((t) => t.requirementScore === null || t.requirementScore === undefined)
            .map((t) => t.id);
          if (toScore.length > 0) {
            this.requirementScoringService
              .enqueueScoreForTickets(toScore, userId, userRole)
              .catch((err) => this.logger.warn(`Req scoring enqueue failed: ${err.message}`));
          }
        }
      } catch (error: any) {
        errors.push({ projectKey: project.projectKey, error: error.message || JSON.stringify(error) });
      }
    }

    if (totalSynced > 0) {
      await this.notificationsService.send(
        userId,
        NotificationType.TICKET_DETECTED,
        'Jira Sync Complete',
        `Sync completed for ${syncedProjects.join(', ')}. Detected ${totalSynced} new/updated ticket(s).`,
        { syncedCount: totalSynced, projects: syncedProjects, errors: errors.length },
      );
    }

    return { synced: totalSynced, projects: syncedProjects, errors };
  }

  async getProjectMeta(projectKey: string, userId: string) {
    const jiraCreds = await this.resolveJiraCreds(userId);

    const project = await this.projectRepository.findOne({ where: { projectKey: projectKey.toUpperCase() } });
    if (!project) throw new NotFoundException(`Project ${projectKey} not found`);

    const authHeader = `Basic ${Buffer.from(`${jiraCreds.email}:${jiraCreds.token}`).toString('base64')}`;
    const normalizedUrl = jiraCreds.jiraBaseUrl.replace(/\/$/, '');
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);
    const upperKey = projectKey.toUpperCase();

    const [statusesRes, issueTypesRes, fieldsRes] = await Promise.all([
      fetch(`${normalizedUrl}/rest/api/3/project/${upperKey}/statuses`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      }),
      fetch(`${normalizedUrl}/rest/api/3/issuetype/project?projectId=${upperKey}`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      }),
      fetch(`${normalizedUrl}/rest/api/3/field`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      }),
    ]);

    const statusesData = statusesRes.ok ? await statusesRes.json() : [];
    const issueTypesRaw = issueTypesRes.ok ? await issueTypesRes.json() : [];
    const jiraFields: any[] = fieldsRes.ok ? await fieldsRes.json() : [];

    const issueTypes: { name: string }[] = [];
    const statusSet = new Set<string>();

    if (Array.isArray(statusesData)) {
      for (const it of statusesData) {
        if (it.name && !issueTypes.find((i) => i.name === it.name)) issueTypes.push({ name: it.name });
        if (Array.isArray(it.statuses)) {
          for (const s of it.statuses) {
            if (s.name) statusSet.add(s.name);
          }
        }
      }
    }

    if (Array.isArray(issueTypesRaw)) {
      for (const it of issueTypesRaw) {
        if (it.name && !issueTypes.find((i) => i.name === it.name)) issueTypes.push({ name: it.name });
      }
    }

    const statuses = Array.from(statusSet).map((name) => ({ name }));

    // Fields we know how to extract mapped to friendly IDs
    const KNOWN_FIELDS = [
      { id: 'summary', name: 'Summary', custom: false },
      { id: 'description', name: 'Description', custom: false },
      { id: 'acceptanceCriteria', name: 'Acceptance Criteria', custom: false },
      { id: 'comments', name: 'Comments', custom: false },
      { id: 'priority', name: 'Priority', custom: false },
      { id: 'labels', name: 'Labels', custom: false },
      { id: 'storyPoints', name: 'Story Points', custom: true },
      { id: 'sprint', name: 'Sprint', custom: true },
    ];

    // Excluded system fields that add no value for LLM context
    const EXCLUDED_FIELD_IDS = new Set([
      'attachment', 'watches', 'votes', 'comment', 'worklog', 'subtasks',
      'issuelinks', 'timetracking', 'timespent', 'aggregatetimespent',
      'timeoriginalestimate', 'aggregatetimeoriginalestimate', 'aggregatetimeestimate',
      'timeestimate', 'progress', 'aggregateprogress', 'workratio',
      'thumbnail', 'flagged', 'lastViewed', 'created', 'updated',
      'resolutiondate', 'duedate', 'statuscategorychangedate',
      'parent', 'subtask', 'issuetype', 'status', 'project',
      'creator', 'reporter', 'assignee', 'security', 'fixVersions',
      'versions', 'resolution', 'environment', 'rank',
    ]);

    const knownIds = new Set(KNOWN_FIELDS.map((f) => f.id));
    const knownNames = new Set(KNOWN_FIELDS.map((f) => f.name.toLowerCase()));

    // Map Jira custom fields we don't already know about
    const jiraCustomFields: { id: string; name: string; custom: boolean }[] = [];
    if (Array.isArray(jiraFields)) {
      for (const f of jiraFields) {
        if (!f.id || !f.name || EXCLUDED_FIELD_IDS.has(f.id)) continue;
        if (knownIds.has(f.id)) continue;
        // Deduplicate by name: skip if a KNOWN_FIELD already covers this concept
        // (e.g. Jira's real customfield_XXXXX for "Acceptance Criteria" vs our synthetic id)
        if (knownNames.has(f.name.toLowerCase())) continue;
        if (f.custom && (f.orderable || f.navigable || f.searchable)) {
          jiraCustomFields.push({ id: f.id, name: f.name, custom: true });
        }
      }
    }

    const fields = [...KNOWN_FIELDS, ...jiraCustomFields];

    return { projectKey: upperKey, issueTypes, statuses, fields };
  }

  async getPromptPreview(
    projectKey: string,
    userId: string,
    overrideAssignments?: Array<{ id: string; role: string }>,
  ): Promise<{
    xml: string;
    systemPrompt: string;
    sampleTicketKey: string | null;
    fieldBreakdown: { primary: string[]; context: string[]; excluded: string[] };
    emptyFields: string[];
  }> {
    const upper = projectKey.toUpperCase();
    const config = await this.getProjectSyncConfig(upper);
    const jiraCreds = await this.resolveJiraCreds(userId);

    const project = await this.projectRepository.findOne({ where: { projectKey: upper } });
    if (!project) throw new NotFoundException(`Project ${upper} not found`);

    const normalizedUrl = jiraCreds.jiraBaseUrl.replace(/\/$/, '');
    const authHeader = `Basic ${Buffer.from(`${jiraCreds.email}:${jiraCreds.token}`).toString('base64')}`;
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);

    let jql = `project = ${upper}`;
    if (config.allowedIssueTypes.length > 0) {
      jql += ` AND issuetype IN (${config.allowedIssueTypes.map((t) => `"${t}"`).join(',')})`;
    }
    jql += ' ORDER BY updated DESC';

    const previewFields = ['summary', 'description', 'priority', 'labels', 'customfield_10074', 'customfield_10016', 'customfield_10020', 'comment'];
    const queryParams = new URLSearchParams();
    queryParams.append('jql', jql);
    queryParams.append('maxResults', '1');
    previewFields.forEach((f) => queryParams.append('fields', f));

    let sampleTicketKey: string | null = null;
    let rawFields: Record<string, any> = {};

    try {
      const res = await fetch(`${normalizedUrl}/rest/api/3/search/jql?${queryParams.toString()}`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const data = await res.json();
        const issue = data.issues?.[0];
        if (issue) {
          sampleTicketKey = issue.key as string;
          rawFields = issue.fields || {};
        }
      }
    } catch {
      // Fall through — use synthetic sample below
    }

    // Use override if provided (reflects unsaved UI state), else fall back to saved config
    const rawAssignments = overrideAssignments ?? (config.fieldsToExtract as any[]) ?? [];
    const assignments = normalizeFieldAssignments(rawAssignments);

    // summary is always emitted at root — remove it from role processing to avoid confusion
    const effectiveAssignments = assignments.filter((a) => a.id !== 'summary');

    const getRole = (fieldId: string): 'primary' | 'context' | 'excluded' | 'unconfigured' => {
      if (effectiveAssignments.length === 0) return 'primary'; // backward compat: all primary
      const found = effectiveAssignments.find((a) => a.id === fieldId);
      return found ? found.role as 'primary' | 'context' | 'excluded' : 'unconfigured';
    };

    const fieldBreakdown = {
      primary: effectiveAssignments.filter((a) => a.role === 'primary').map((a) => a.id),
      context: effectiveAssignments.filter((a) => a.role === 'context').map((a) => a.id),
      excluded: effectiveAssignments.filter((a) => a.role === 'excluded').map((a) => a.id),
    };

    const escXml = (v: string) =>
      String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const extractText = (node: any): string => {
      if (!node) return '';
      if (typeof node === 'string') return node;
      if (node.type === 'text') return node.text ?? '';
      if (Array.isArray(node.content)) return node.content.map(extractText).join(' ');
      if (node.content) return extractText(node.content);
      return '';
    };

    const primaryLines: string[] = [];
    const contextLines: string[] = [];
    const emptyFields: string[] = [];

    // Emits the field into the correct section; shows a placeholder comment when value is absent
    const addFieldOrPlaceholder = (
      fieldId: string,
      xmlTag: string,
      value: string | null | undefined,
    ) => {
      const role = getRole(fieldId);
      if (role === 'excluded' || role === 'unconfigured') return;
      const target = role === 'primary' ? primaryLines : contextLines;
      if (value) {
        target.push(`    <${xmlTag}>${escXml(value)}</${xmlTag}>`);
      } else {
        target.push(`    <!-- ${xmlTag}: not populated in this sample ticket -->`);
        emptyFields.push(fieldId);
      }
    };

    // description
    const descText = extractText(rawFields.description) ||
      (sampleTicketKey ? null : 'As a user I want to reset my password so I can regain access to my account.');
    addFieldOrPlaceholder('description', 'description', descText);

    // acceptanceCriteria (multi-element structure)
    const acRole = getRole('acceptanceCriteria');
    if (acRole !== 'excluded' && acRole !== 'unconfigured') {
      const acText = rawFields.customfield_10074 ? extractText(rawFields.customfield_10074) : null;
      const target = acRole === 'primary' ? primaryLines : contextLines;
      if (acText) {
        target.push(`    <acceptance_criteria>`);
        target.push(`      <criterion>${escXml(acText)}</criterion>`);
        target.push(`    </acceptance_criteria>`);
      } else if (!sampleTicketKey) {
        target.push(`    <acceptance_criteria>`);
        target.push(`      <criterion>System sends reset email within 30 seconds</criterion>`);
        target.push(`      <criterion>Reset link expires after 24 hours</criterion>`);
        target.push(`    </acceptance_criteria>`);
      } else {
        target.push(`    <!-- acceptance_criteria: not populated in this sample ticket -->`);
        emptyFields.push('acceptanceCriteria');
      }
    }

    addFieldOrPlaceholder('comments', 'comments',
      rawFields.comment?.comments?.length > 0
        ? `[${rawFields.comment.comments.length} comment(s)]`
        : null,
    );
    addFieldOrPlaceholder('priority', 'priority', rawFields.priority?.name ?? null);
    addFieldOrPlaceholder('labels', 'labels', (rawFields.labels as string[] | undefined)?.join(', ') ?? null);
    addFieldOrPlaceholder('storyPoints', 'story_points',
      rawFields.customfield_10016 != null ? String(rawFields.customfield_10016) : null,
    );
    addFieldOrPlaceholder('sprint', 'sprint',
      rawFields.customfield_10020?.name ?? rawFields.customfield_10020?.title ?? null,
    );

    // Custom fields — indicate that their value is resolved at parse time from raw Jira data
    const knownIds = new Set(['description', 'acceptanceCriteria', 'comments', 'priority', 'labels', 'storyPoints', 'sprint', 'summary']);
    for (const a of effectiveAssignments) {
      if (knownIds.has(a.id) || a.role === 'excluded') continue;
      const target = a.role === 'primary' ? primaryLines : contextLines;
      target.push(`    <!-- ${a.id}: custom field — value resolved at parse time -->`);
    }

    const jiraKey = sampleTicketKey ?? `${upper}-SAMPLE`;
    const summary = (rawFields.summary as string | undefined) ?? 'Sample: Password Reset Feature';

    const lines: string[] = ['<ticket>'];
    lines.push(`  <key>${escXml(jiraKey)}</key>`);
    lines.push(`  <summary>${escXml(summary)}</summary>`);

    if (primaryLines.length > 0) {
      lines.push('  <primary_fields>');
      lines.push(...primaryLines);
      lines.push('  </primary_fields>');
    } else if (fieldBreakdown.primary.length > 0) {
      lines.push('  <primary_fields>');
      lines.push('    <!-- all primary fields are empty in this sample ticket -->');
      lines.push('  </primary_fields>');
    }

    if (contextLines.length > 0) {
      lines.push('  <context_fields>');
      lines.push(...contextLines);
      lines.push('  </context_fields>');
    } else if (fieldBreakdown.context.length > 0) {
      lines.push('  <context_fields>');
      lines.push('    <!-- all context fields are empty in this sample ticket -->');
      lines.push('  </context_fields>');
    }

    lines.push('</ticket>');

    return { xml: lines.join('\n'), systemPrompt: PARSER_SYSTEM_PROMPT, sampleTicketKey, fieldBreakdown, emptyFields };
  }

  async syncProject(projectKey: string, userId: string, userRole: string) {
    return this.syncTickets(userId, userRole, [projectKey.toUpperCase()], true);
  }

  private async fetchJiraIssues(
    projectKey: string,
    jiraUrl: string,
    email: string,
    apiToken: string,
    config: JiraProject,
    fullSync?: boolean,
  ): Promise<any[]> {
    const lookbackMinutes = this.configService.get<number>('jira.pollLookbackMinutes', 3);
    const maxResults = this.configService.get<number>('jira.maxResultsPerPoll', 50);
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);
    const normalizedUrl = jiraUrl.replace(/\/$/, '');

    let jql = fullSync
      ? `project = "${projectKey}"`
      : `project = "${projectKey}" AND updated >= "-${lookbackMinutes}m"`;

    if (config.allowedIssueTypes?.length > 0) {
      const types = config.allowedIssueTypes.map((t) => `"${t}"`).join(',');
      jql += ` AND issuetype IN (${types})`;
    }
    // triggerStatuses only applies to incremental polls, not full syncs
    if (!fullSync && config.triggerStatuses?.length > 0) {
      const statuses = config.triggerStatuses.map((s) => `"${s}"`).join(',');
      jql += ` AND status IN (${statuses})`;
    }
    jql += ' ORDER BY updated DESC';

    const fields = [
      'summary',
      'description',
      'status',
      'priority',
      'issuetype',
      'assignee',
      'labels',
      'components',
      'created',
      'updated',
      'customfield_10074',
      'customfield_10109',
      'customfield_10020',
      'customfield_10016',
      'comment',
    ];

    const queryParams = new URLSearchParams();
    queryParams.append('jql', jql);
    queryParams.append('maxResults', String(maxResults));
    fields.forEach((field) => queryParams.append('fields', field));

    const url = `${normalizedUrl}/rest/api/3/search/jql?${queryParams.toString()}`;
    const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(`Jira API returned ${response.status}: ${response.statusText}${errorBody ? ` — ${errorBody}` : ''}`);
    }

    const data = await response.json();
    return data.issues || [];
  }
}
