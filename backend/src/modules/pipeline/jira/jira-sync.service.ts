import { Injectable, Logger, NotFoundException, BadRequestException, Inject, forwardRef, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JiraProject } from './entities/jira-project.entity';
import { JiraTicket, JiraTicketStatus } from './entities/jira-ticket.entity';
import { UpdateJiraSyncConfigDto } from './dto/update-jira-sync-config.dto';
import { JiraDedupService } from './jira-dedup.service';
import { UsersService } from '../../identity/users/users.service';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';
import { RequirementWorkflowService } from '../requirement-workflow/requirement-workflow.service';
import { RequirementScoringService } from '../requirement-scoring/requirement-scoring.service';
import { SettingsService } from '../../platform/settings/settings.service';
import { ProjectConfigResponseDto } from './dto/project-config.dto';
import { FieldAssignmentDto } from './dto/update-jira-sync-config.dto';
import {
  PARSER_SYSTEM_PROMPT,
  buildParserUserPrompt,
  buildAcceptanceCriteriaContent,
  escapeXml,
  type FieldSection,
} from '../parser/parser-prompt.template';
import { ParserService } from '../parser/parser.service';


// Excluded system fields that add no value for LLM context
const EXCLUDED_FIELD_IDS = new Set([
  'attachment', 'watches', 'votes', 'comment', 'worklog', 'subtasks',
  'issuelinks', 'timetracking', 'timespent', 'aggregatetimespent',
  'timeoriginalestimate', 'aggregatetimeoriginalestimate', 'aggregatetimeestimate',
  'timeestimate', 'progress', 'aggregateprogress', 'workratio',
  'thumbnail', 'flagged', 'lastViewed', 'created', 'updated',
  'resolutiondate', 'duedate', 'statuscategorychangedate',
  'parent', 'subtask', 'issuetype', 'status', 'project',
  'creator', 'assignee', 'security', 'fixVersions',
  'versions', 'resolution', 'environment', 'rank',
]);

// Semantic field IDs handled by the known extraction path in getPromptPreview
const SEMANTIC_FIELD_IDS = new Set([
  'description', 'acceptanceCriteria', 'comments', 'priority', 'labels', 'storyPoints', 'sprint', 'summary',
]);

// Standard fields always available
const STANDARD_FIELDS = [
  { id: 'summary', name: 'Summary', custom: false },
  { id: 'description', name: 'Description', custom: false },
  { id: 'comments', name: 'Comments', custom: false },
  { id: 'priority', name: 'Priority', custom: false },
  { id: 'labels', name: 'Labels', custom: false },
];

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
    @Optional()
    @Inject(forwardRef(() => ParserService))
    private readonly parserService: ParserService | null,
    @Optional()
    @Inject(forwardRef(() => RequirementWorkflowService))
    private readonly requirementWorkflowService: RequirementWorkflowService | null,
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
    tenantId?: string,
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

        const result = await this.dedupService.deduplicate(issues, project, userId, effectiveFullSync);


        totalSynced += result.newTickets.length + result.updatedTickets.length;
        syncedProjects.push(project.projectKey);

        // Step 4: Trigger AI Parsing (which leads to Scoring)
        const changedTicketIds = [...result.newTickets, ...result.updatedTickets].map((t) => t.id);
        
        // Sweep for any tickets in READY_FOR_PARSING status for this project that might have been missed/stuck
        const stuckTickets = await this.ticketRepository.find({
          where: {
            projectId: project.id,
            status: JiraTicketStatus.READY_FOR_PARSING,
            parsedFields: IsNull(),
          },
          select: ['id'],
        });
        const stuckTicketIds = stuckTickets.map(t => t.id);
        
        const toProcess = [...new Set([...changedTicketIds, ...stuckTicketIds])];

        if (toProcess.length > 0 && config.syncMode === 'auto') {
          if (this.requirementWorkflowService) {
            for (const ticketId of toProcess) {
              this.requirementWorkflowService
                .startWorkflow({
                  jiraTicketId: ticketId,
                  tenantId: tenantId ?? '00000000-0000-0000-0000-000000000001',
                  projectId: project.id,
                  userId,
                  userRole,
                })
                .catch((err) => this.logger.warn(`Workflow start failed for ${ticketId}: ${err.message}`));
            }
          } else if (this.parserService) {
            this.parserService
              .enqueueParseForTickets(toProcess, userId, userRole)
              .catch((err) => this.logger.warn(`Parsing enqueue failed: ${err.message}`));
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

  async processTickets(ticketIds: string[], userId: string, userRole: string, tenantId?: string) {
    if (!this.requirementWorkflowService) {
      throw new BadRequestException('Requirement Workflow Service is not available');
    }
    
    let processedCount = 0;
    const errors: { ticketId: string; error: string }[] = [];
    
    for (const ticketId of ticketIds) {
      try {
        const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
        if (!ticket) {
          errors.push({ ticketId, error: 'Ticket not found' });
          continue;
        }
        
        await this.requirementWorkflowService.startWorkflow({
          jiraTicketId: ticket.id,
          tenantId: tenantId ?? '00000000-0000-0000-0000-000000000001',
          projectId: ticket.projectId,
          userId,
          userRole,
        });
        processedCount++;
      } catch (err: any) {
        errors.push({ ticketId, error: err.message });
      }
    }
    
    return { processed: processedCount, errors };
  }

  async resyncTickets(ticketIds: string[], userId: string) {
    const tickets = await this.ticketRepository.findByIds(ticketIds);
    if (tickets.length === 0) return { synced: 0, errors: [] };

    const jiraCreds = await this.resolveJiraCreds(userId);
    const normalizedUrl = jiraCreds.jiraBaseUrl.replace(/\/$/, '');
    const authHeader = `Basic ${Buffer.from(`${jiraCreds.email}:${jiraCreds.token}`).toString('base64')}`;
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);

    // Group by project to use correct config
    const ticketsByProject = tickets.reduce((acc, ticket) => {
      if (!acc[ticket.projectId]) acc[ticket.projectId] = [];
      acc[ticket.projectId].push(ticket.jiraKey);
      return acc;
    }, {} as Record<string, string[]>);

    let totalSynced = 0;
    for (const [projectId, keys] of Object.entries(ticketsByProject)) {
      const project = await this.projectRepository.findOne({ where: { id: projectId } });
      if (!project) continue;

      const jql = `issueKey IN (${keys.join(',')})`;
      const fields = ['summary', 'description', 'status', 'priority', 'issuetype', 'assignee', 'reporter', 'labels', 'components', 'created', 'updated', 'customfield_10074', 'customfield_10109', 'customfield_10072', 'customfield_10020', 'customfield_10016', 'comment'];
      
      const config = await this.getProjectSyncConfig(project.projectKey);
      for (const a of config.fieldsToExtract || []) {
        if (typeof a !== 'string' && a.id && !fields.includes(a.id)) fields.push(a.id);
      }

      try {
        const response = await fetch(`${normalizedUrl}/rest/api/3/search/jql`, {
          method: 'POST',
          headers: { Authorization: authHeader, Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ jql, maxResults: keys.length, fields }),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (response.ok) {
          const data = await response.json();
          const issues = data.issues || [];
          
          // Use forceReExtract=true to guarantee it resets the parsed status if content changed
          const result = await this.dedupService.deduplicate(issues, project, userId, true);
          totalSynced += result.updatedTickets.length + result.newTickets.length;
        }
      } catch (err: any) {
        this.logger.error(`Targeted resync failed for project ${project.projectKey}: ${err.message}`);
      }
    }

    return { synced: totalSynced };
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


    const standardIds = new Set(STANDARD_FIELDS.map((f) => f.id));

    // Include ALL Jira custom fields — do NOT hide fields by name
    const jiraCustomFields: { id: string; name: string; custom: boolean }[] = [];
    if (Array.isArray(jiraFields)) {
      for (const f of jiraFields) {
        if (!f.id || !f.name || EXCLUDED_FIELD_IDS.has(f.id)) continue;
        if (standardIds.has(f.id)) continue;
        if (f.custom && (f.orderable || f.navigable || f.searchable)) {
          jiraCustomFields.push({ id: f.id, name: f.name, custom: true });
        }
      }
    }

    const fields = [...STANDARD_FIELDS, ...jiraCustomFields];


    return { projectKey: upperKey, issueTypes, statuses, fields };
  }

  async getPromptPreview(
    projectKey: string,
    userId: string,
    overrideAssignments?: FieldAssignmentDto[],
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

    let sampleTicketKey: string | null = null;
    let rawFields: Record<string, any> = {};

    try {
      const res = await fetch(`${normalizedUrl}/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { Authorization: authHeader, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ jql, maxResults: 1, fields: previewFields }),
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
    const assignments = overrideAssignments ?? (config.fieldsToExtract as FieldAssignmentDto[]) ?? [];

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

    const extractText = (node: any): string => {
      if (!node) return '';
      if (typeof node === 'string') return node;
      if (node.type === 'text') return node.text ?? '';
      if (Array.isArray(node.content)) return node.content.map(extractText).join(' ');
      if (node.content) return extractText(node.content);
      return '';
    };

    const primaryFields: FieldSection[] = [];
    const contextFields: FieldSection[] = [];
    const emptyFields: string[] = [];

    // Emits the field into the correct section; shows a placeholder comment when value is absent
    const addFieldOrPlaceholder = (
      fieldId: string,
      xmlTag: string,
      value: string | null | undefined,
    ) => {
      const role = getRole(fieldId);
      if (role === 'excluded' || role === 'unconfigured') return;
      const target = role === 'primary' ? primaryFields : contextFields;
      if (value) {
        target.push({ xmlTag, content: `<${xmlTag}>${escapeXml(value)}</${xmlTag}>` });
      } else {
        target.push({ xmlTag, content: `<!-- ${xmlTag}: not populated in this sample ticket -->` });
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
      const assignment = assignments.find(a => a.mapTo === 'acceptanceCriteria');
      const acRaw = assignment ? rawFields[assignment.id] : null;
      const acText = acRaw ? extractText(acRaw) : null;
      const target = acRole === 'primary' ? primaryFields : contextFields;
      
      if (acText) {
        target.push({ xmlTag: 'acceptance_criteria', content: buildAcceptanceCriteriaContent([acText]) });
      } else if (!sampleTicketKey) {
        target.push({ 
          xmlTag: 'acceptance_criteria', 
          content: buildAcceptanceCriteriaContent([
            'System sends reset email within 30 seconds',
            'Reset link expires after 24 hours'
          ])
        });
      } else {
        target.push({ xmlTag: 'acceptance_criteria', content: `<!-- acceptance_criteria: not populated in this sample ticket -->` });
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
    
    // Story Points & Sprint mapping
    const spField = assignments.find(a => a.mapTo === 'storyPoints')?.id || 'customfield_10016';
    const sprintField = assignments.find(a => a.mapTo === 'sprint')?.id || 'customfield_10020';

    addFieldOrPlaceholder('storyPoints', 'story_points',
      rawFields[spField] != null ? String(rawFields[spField]) : null,
    );
    addFieldOrPlaceholder('sprint', 'sprint',
      rawFields[sprintField]?.name ?? rawFields[sprintField]?.title ?? null,
    );

    // Custom fields — indicate that their value is resolved at parse time from raw Jira data
    for (const a of effectiveAssignments) {
      if (SEMANTIC_FIELD_IDS.has(a.id) || a.role === 'excluded') continue;
      const target = a.role === 'primary' ? primaryFields : contextFields;
      target.push({ xmlTag: a.id, content: `<!-- ${a.id}: custom field — value resolved at parse time -->` });
    }

    const jiraKey = sampleTicketKey ?? `${upper}-SAMPLE`;
    const summary = (rawFields.summary as string | undefined) ?? 'Sample: Password Reset Feature';

    const xml = buildParserUserPrompt({
      jiraKey,
      summary,
      primaryFields,
      contextFields,
    });

    return { xml, systemPrompt: PARSER_SYSTEM_PROMPT, sampleTicketKey, fieldBreakdown, emptyFields };
  }

  async syncProject(projectKey: string, userId: string, userRole: string, tenantId?: string) {
    return this.syncTickets(userId, userRole, [projectKey.toUpperCase()], true, tenantId);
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
    // triggerStatuses applies to both full syncs and incremental polls to ensure consistency
    if (config.triggerStatuses?.length > 0) {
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
      'reporter',
      'labels',
      'components',
      'created',
      'updated',
      'customfield_10074',
      'customfield_10109',
      'customfield_10072',
      'customfield_10020',
      'customfield_10016',
      'comment',
    ];

    // Add any mapped custom fields from config
    const assignments = config.fieldsToExtract || [];
    for (const a of assignments) {
      if (typeof a !== 'string' && a.id && !fields.includes(a.id)) {
        fields.push(a.id);
      }
    }


    const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

    const response = await fetch(`${normalizedUrl}/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ jql, maxResults, fields }),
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
