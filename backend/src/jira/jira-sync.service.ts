import { Injectable, Logger, NotFoundException, BadRequestException, Inject, forwardRef, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JiraProject } from './entities/jira-project.entity';
import { JiraProjectConfig } from './entities/jira-project-config.entity';
import { UpdateJiraSyncConfigDto } from './dto/update-jira-sync-config.dto';
import { JiraDedupService } from './jira-dedup.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { RequirementScoringService } from '../requirement-scoring/requirement-scoring.service';
import { SettingsService } from '../settings/settings.service';
import { ProjectConfigResponseDto } from './dto/project-config.dto';

@Injectable()
export class JiraSyncService {
  private readonly logger = new Logger(JiraSyncService.name);

  constructor(
    @InjectRepository(JiraProject)
    private readonly projectRepository: Repository<JiraProject>,
    @InjectRepository(JiraProjectConfig)
    private readonly projectConfigRepository: Repository<JiraProjectConfig>,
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

  async getProjectSyncConfig(projectKey: string): Promise<JiraProjectConfig> {
    const upper = projectKey.toUpperCase();
    const config = await this.projectConfigRepository.findOne({ where: { projectKey: upper } });
    if (config) return config;

    return {
      projectKey: upper,
      allowedIssueTypes: [],
      triggerStatuses: [],
      syncMode: 'manual',
      fieldsToExtract: [],
    } as unknown as JiraProjectConfig;
  }

  async updateProjectSyncConfig(projectKey: string, dto: UpdateJiraSyncConfigDto): Promise<JiraProjectConfig> {
    const upper = projectKey.toUpperCase();

    const project = await this.projectRepository.findOne({ where: { projectKey: upper } });
    if (!project) {
      throw new NotFoundException(`Project ${upper} not found`);
    }

    let config = await this.projectConfigRepository.findOne({ where: { projectKey: upper } });
    if (!config) {
      config = this.projectConfigRepository.create({ projectKey: upper });
    }

    if (dto.issueTypes !== undefined) config.allowedIssueTypes = dto.issueTypes;
    if (dto.statusTriggers !== undefined) config.triggerStatuses = dto.statusTriggers;
    if (dto.syncMode !== undefined) config.syncMode = dto.syncMode;
    if (dto.fieldsToExtract !== undefined) config.fieldsToExtract = dto.fieldsToExtract;

    return this.projectConfigRepository.save(config);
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
        const projectUrl = project.jiraUrl || jiraCreds.jiraBaseUrl;
        const issues = await this.fetchJiraIssues(
          project.projectKey,
          projectUrl,
          jiraCreds.email,
          jiraCreds.token,
          config,
          fullSync,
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
    const normalizedUrl = (project.jiraUrl || jiraCreds.jiraBaseUrl).replace(/\/$/, '');
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);
    const upperKey = projectKey.toUpperCase();

    const [statusesRes, issueTypesRes] = await Promise.all([
      fetch(`${normalizedUrl}/rest/api/3/project/${upperKey}/statuses`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      }),
      fetch(`${normalizedUrl}/rest/api/3/issuetype/project?projectId=${upperKey}`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      }),
    ]);

    const statusesData = statusesRes.ok ? await statusesRes.json() : [];
    const issueTypesRaw = issueTypesRes.ok ? await issueTypesRes.json() : [];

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

    return { projectKey: projectKey.toUpperCase(), issueTypes, statuses };
  }

  async syncProject(projectKey: string, userId: string, userRole: string) {
    return this.syncTickets(userId, userRole, [projectKey.toUpperCase()], true);
  }

  private async fetchJiraIssues(
    projectKey: string,
    jiraUrl: string,
    email: string,
    apiToken: string,
    config: JiraProjectConfig,
    fullSync?: boolean,
  ): Promise<any[]> {
    const lookbackMinutes = this.configService.get<number>('jira.pollLookbackMinutes', 3);
    const maxResults = this.configService.get<number>('jira.maxResultsPerPoll', 50);
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);
    const normalizedUrl = jiraUrl.replace(/\/$/, '');

    let jql = fullSync
      ? `project = ${projectKey}`
      : `project = ${projectKey} AND updated >= "-${lookbackMinutes}m"`;
      
    if (config.allowedIssueTypes.length > 0) {
      const types = config.allowedIssueTypes.map((t) => `"${t}"`).join(',');
      jql += ` AND issuetype IN (${types})`;
    }
    if (config.triggerStatuses.length > 0) {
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
      throw new Error(`Jira API returned ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return data.issues || [];
  }
}
