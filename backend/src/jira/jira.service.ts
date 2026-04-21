import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomBytes, createHmac, timingSafeEqual } from 'crypto';
import { JiraProject } from './entities/jira-project.entity';
import { JiraTicket, JiraTicketStatus } from './entities/jira-ticket.entity';
import { JiraWebhook } from './entities/jira-webhook.entity';
import { JiraProjectConfig } from './entities/jira-project-config.entity';
import { JiraDedupService } from './jira-dedup.service';
import { AddProjectDto } from './dto/add-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { TicketFilterDto } from './dto/ticket-filter.dto';
import { RegisterWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';
import { SaveProjectConfigDto } from './dto/project-config.dto';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { GeneratorService } from '../generator/generator.service';
import { RequirementScoringService } from '../requirement-scoring/requirement-scoring.service';
import { getRequirementScoreLabel } from './entities/jira-ticket.entity';

@Injectable()
export class JiraService {
  private readonly logger = new Logger(JiraService.name);
  private statsCache:
    | {
        expiresAt: number;
        value: {
          total: number;
          ready: number;
          new: number;
          generated: number;
          inProgress: number;
          failed: number;
          lastSyncedAt: Date | null;
          lastSyncedBy: string | null;
        };
      }
    | null = null;

  constructor(
    @InjectRepository(JiraProject)
    private readonly projectRepository: Repository<JiraProject>,
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
    @InjectRepository(JiraWebhook)
    private readonly webhookRepository: Repository<JiraWebhook>,
    @InjectRepository(JiraProjectConfig)
    private readonly projectConfigRepository: Repository<JiraProjectConfig>,
    private readonly dedupService: JiraDedupService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => GeneratorService))
    private readonly generatorService: GeneratorService,
    @Optional()
    @Inject(forwardRef(() => RequirementScoringService))
    private readonly requirementScoringService: RequirementScoringService | null,
  ) {}

  // ─── Project Management ────────────────────────────────────

  async getProjects(): Promise<JiraProject[]> {
    return this.projectRepository.find({ order: { createdAt: 'DESC' } });
  }

  async addProject(dto: AddProjectDto, userId: string): Promise<JiraProject> {
    const existing = await this.projectRepository.findOne({
      where: { projectKey: dto.projectKey },
    });
    if (existing) {
      throw new BadRequestException(`Project ${dto.projectKey} is already configured`);
    }

    const project = this.projectRepository.create({
      projectKey: dto.projectKey.toUpperCase(),
      projectName: dto.projectName,
      jiraUrl: dto.jiraUrl || this.configService.get<string>('jira.baseUrl', ''),
      pollingEnabled: dto.pollingEnabled ?? true,
      createdBy: userId,
    });

    const saved = await this.projectRepository.save(project);
    this.logger.log(`Project added: ${saved.projectKey}`);
    return saved;
  }

  async removeProject(id: string): Promise<void> {
    const project = await this.projectRepository.findOne({ where: { id } });
    if (!project) {
      throw new NotFoundException(`Project not found`);
    }
    // Also remove config if it exists
    await this.projectConfigRepository.delete({ projectKey: project.projectKey });
    await this.projectRepository.remove(project);
    this.logger.log(`Project removed: ${project.projectKey}`);
  }

  async updateProject(id: string, dto: UpdateProjectDto): Promise<JiraProject> {
    const project = await this.projectRepository.findOne({ where: { id } });
    if (!project) {
      throw new NotFoundException(`Project not found`);
    }

    const newProjectKey = dto.projectKey ? dto.projectKey.toUpperCase() : project.projectKey;
    let keyChanged = false;

    if (dto.projectKey && newProjectKey !== project.projectKey) {
      const existing = await this.projectRepository.findOne({
        where: { projectKey: newProjectKey },
      });
      if (existing) {
        throw new BadRequestException(`Project with key ${newProjectKey} is already configured`);
      }
      keyChanged = true;
    }

    const oldKey = project.projectKey;

    if (dto.projectName !== undefined) project.projectName = dto.projectName;
    if (dto.jiraUrl !== undefined) project.jiraUrl = dto.jiraUrl;
    if (dto.pollingEnabled !== undefined) project.pollingEnabled = dto.pollingEnabled;
    if (keyChanged) project.projectKey = newProjectKey;

    if (keyChanged) {
      const queryRunner = this.projectRepository.manager.connection.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();

      try {
        await queryRunner.manager.save(JiraProject, project);
        await queryRunner.manager.update(JiraProjectConfig, { projectKey: oldKey }, { projectKey: newProjectKey });
        await queryRunner.manager.update(JiraWebhook, { projectKey: oldKey }, { projectKey: newProjectKey });
        
        await queryRunner.commitTransaction();
        this.logger.log(`Project updated and key cascaded: ${oldKey} -> ${newProjectKey}`);
      } catch (error) {
        await queryRunner.rollbackTransaction();
        this.logger.error(`Failed to update project: ${error}`);
        throw new BadRequestException('Failed to update project data');
      } finally {
        await queryRunner.release();
      }
    } else {
      await this.projectRepository.save(project);
      this.logger.log(`Project updated: ${project.projectKey}`);
    }

    return project;
  }

  // ─── Per-Project Config ────────────────────────────────────

  async getProjectConfig(projectKey: string): Promise<JiraProjectConfig> {
    const upper = projectKey.toUpperCase();
    const config = await this.projectConfigRepository.findOne({ where: { projectKey: upper } });
    if (config) return config;

    // Return a default (unsaved) config if none exists
    const defaults = this.projectConfigRepository.create({
      projectKey: upper,
      allowedIssueTypes: [],
      triggerStatuses: [],
      autoGenerate: false,
    });
    return defaults;
  }

  async saveProjectConfig(projectKey: string, dto: SaveProjectConfigDto): Promise<JiraProjectConfig> {
    const upper = projectKey.toUpperCase();

    // Verify project exists
    const project = await this.projectRepository.findOne({ where: { projectKey: upper } });
    if (!project) {
      throw new NotFoundException(`Project ${upper} not found`);
    }

    let config = await this.projectConfigRepository.findOne({ where: { projectKey: upper } });
    if (!config) {
      config = this.projectConfigRepository.create({ projectKey: upper });
    }

    if (dto.allowedIssueTypes !== undefined) config.allowedIssueTypes = dto.allowedIssueTypes;
    if (dto.triggerStatuses !== undefined) config.triggerStatuses = dto.triggerStatuses;
    if (dto.autoGenerate !== undefined) config.autoGenerate = dto.autoGenerate;

    return this.projectConfigRepository.save(config);
  }

  /**
   * Fetch available issue types and statuses for a project from Jira API.
   * Used to populate the per-project config UI.
   */
  async getProjectMeta(projectKey: string, userId: string) {
    const jiraCreds = await this.usersService.getDecryptedJiraToken(userId);
    if (!jiraCreds) {
      throw new BadRequestException('No Jira API token configured.');
    }

    const project = await this.projectRepository.findOne({
      where: { projectKey: projectKey.toUpperCase() },
    });
    if (!project) {
      throw new NotFoundException(`Project ${projectKey} not found`);
    }

    const authHeader = `Basic ${Buffer.from(`${jiraCreds.email}:${jiraCreds.token}`).toString('base64')}`;
    const normalizedUrl = project.jiraUrl.replace(/\/$/, '');
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);
    const upperKey = projectKey.toUpperCase();

    // Fetch statuses (grouped by issue type) and issue types in parallel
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

    // /project/:key/statuses returns [{name, statuses:[{name}]}] grouped by issue type
    const issueTypes: { name: string }[] = [];
    const statusSet = new Set<string>();

    if (Array.isArray(statusesData)) {
      for (const it of statusesData) {
        if (it.name && !issueTypes.find((i) => i.name === it.name)) {
          issueTypes.push({ name: it.name });
        }
        if (Array.isArray(it.statuses)) {
          for (const s of it.statuses) {
            if (s.name) statusSet.add(s.name);
          }
        }
      }
    }

    // Merge issue types from the dedicated issuetype endpoint
    if (Array.isArray(issueTypesRaw)) {
      for (const it of issueTypesRaw) {
        if (it.name && !issueTypes.find((i) => i.name === it.name)) {
          issueTypes.push({ name: it.name });
        }
      }
    }

    const statuses = Array.from(statusSet).map((name) => ({ name }));

    return {
      projectKey: projectKey.toUpperCase(),
      issueTypes,
      statuses,
    };
  }

  // ─── Ticket Queries ────────────────────────────────────────

  async getTickets(filters: TicketFilterDto) {
    const qb = this.ticketRepository.createQueryBuilder('t');

    if (filters.projectKey) {
      qb.innerJoin(JiraProject, 'p', 'p.id = t.projectId')
        .andWhere('p.projectKey = :projectKey', { projectKey: filters.projectKey });
    }

    if (filters.status) {
      qb.andWhere('t.status = :status', { status: filters.status });
    }

    if (filters.module) {
      qb.andWhere('t.module = :module', { module: filters.module });
    }

    if (filters.issueType) {
      qb.andWhere('t.issue_type = :issueType', { issueType: filters.issueType });
    }

    if (filters.search) {
      qb.andWhere(
        '(t.summary ILIKE :search OR t.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const pageSize = filters.pageSize || 20;

    qb.orderBy('t.fetchedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [rawData, total] = await qb.getManyAndCount();

    const projectIds = [...new Set(rawData.map((t) => t.projectId))];
    const projects = projectIds.length
      ? await this.projectRepository.findByIds(projectIds)
      : [];
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const data = rawData.map((ticket) => {
      const project = projectMap.get(ticket.projectId);
      return {
        ...ticket,
        projectKey: project?.projectKey || null,
        externalUrl: project?.jiraUrl ? `${project.jiraUrl.replace(/\/$/, '')}/browse/${ticket.jiraKey}` : null,
        requirementScoreLabel: getRequirementScoreLabel(ticket.requirementScore, ticket.requirementScorePct),
      };
    });

    return {
      data,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async getTicketById(id: string) {
    const ticket = await this.ticketRepository.findOne({ where: { id } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }

    const project = ticket.projectId
      ? await this.projectRepository.findOne({ where: { id: ticket.projectId } })
      : null;

    return {
      ...ticket,
      projectKey: project?.projectKey || null,
      externalUrl: project?.jiraUrl
        ? `${project.jiraUrl.replace(/\/$/, '')}/browse/${ticket.jiraKey}`
        : null,
      requirementScoreLabel: getRequirementScoreLabel(ticket.requirementScore, ticket.requirementScorePct),
    };
  }

  async getTicketStats() {
    const now = Date.now();
    if (this.statsCache && this.statsCache.expiresAt > now) {
      return this.statsCache.value;
    }

    const [
      total,
      ready,
      newCount,
      lastSyncedRaw,
      latestFetchedByRaw,
      generatedRaw,
      inProgressRaw,
      failedRaw,
    ] = await Promise.all([
      this.ticketRepository.count(),
      this.ticketRepository.count({ where: { status: JiraTicketStatus.READY_FOR_GENERATION } }),
      this.ticketRepository.count({ where: { status: JiraTicketStatus.NEW } }),
      this.ticketRepository
        .createQueryBuilder('t')
        .select('MAX(t.fetched_at)', 'lastSyncedAt')
        .getRawOne(),
      this.ticketRepository
        .createQueryBuilder('t')
        .select('t.fetched_by', 'fetchedBy')
        .where('t.fetched_by IS NOT NULL')
        .orderBy('t.fetched_at', 'DESC')
        .limit(1)
        .getRawOne(),
      this.ticketRepository.manager.query(
        `SELECT COUNT(DISTINCT ticket_id)::int AS count
         FROM generation_jobs
         WHERE status = 'completed'`,
      ),
      this.ticketRepository.manager.query(
        `SELECT COUNT(DISTINCT ticket_id)::int AS count
         FROM generation_jobs
         WHERE status IN ('queued', 'processing')`,
      ),
      this.ticketRepository.manager.query(
        `SELECT COUNT(DISTINCT ticket_id)::int AS count
         FROM generation_jobs
         WHERE status = 'failed'`,
      ),
    ]);

    const lastSyncedAt = lastSyncedRaw?.lastSyncedAt ? new Date(lastSyncedRaw.lastSyncedAt) : null;
    let lastSyncedBy: string | null = null;

    if (latestFetchedByRaw?.fetchedBy) {
      try {
        const user = await this.usersService.findById(latestFetchedByRaw.fetchedBy);
        lastSyncedBy = user.email;
      } catch {
        lastSyncedBy = latestFetchedByRaw.fetchedBy;
      }
    }

    const value = {
      total,
      ready,
      new: newCount,
      generated: Number(generatedRaw?.[0]?.count || 0),
      inProgress: Number(inProgressRaw?.[0]?.count || 0),
      failed: Number(failedRaw?.[0]?.count || 0),
      lastSyncedAt,
      lastSyncedBy,
    };

    this.statsCache = {
      value,
      expiresAt: now + 60_000,
    };

    return value;
  }

  // ─── Jira Cloud API Sync ──────────────────────────────────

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

    const jiraCreds = await this.usersService.getDecryptedJiraToken(userId);
    if (!jiraCreds) {
      throw new BadRequestException(
        'No Jira API token configured. Please add your Jira token in Settings.',
      );
    }

    let totalSynced = 0;
    const syncedProjects: string[] = [];
    const errors: { projectKey: string; error: string }[] = [];

    this.logger.log(`Starting sync for ${projects.length} project(s): ${projects.map(p => p.projectKey).join(', ')}`);

    for (const project of projects) {
      try {
        const config = await this.getProjectConfig(project.projectKey);
        const issues = await this.fetchJiraIssues(
          project.projectKey,
          project.jiraUrl,
          jiraCreds.email,
          jiraCreds.token,
          config.allowedIssueTypes,
          config.triggerStatuses,
          fullSync,
        );

        this.logger.debug(`Fetched ${issues.length} issues for ${project.projectKey}`);

        const result = await this.dedupService.deduplicate(issues, project.id, userId);

        totalSynced += result.newTickets.length + result.updatedTickets.length;
        syncedProjects.push(project.projectKey);

        this.logger.log({
          message: `Sync complete for ${project.projectKey}`,
          new: result.newTickets.length,
          updated: result.updatedTickets.length,
          skipped: result.skippedCount,
        });

        // Enqueue requirement scoring for new/updated tickets asynchronously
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
        const errorMsg = error.message || JSON.stringify(error);
        this.logger.error(`Failed to sync project ${project.projectKey}: ${errorMsg}`, error.stack);
        errors.push({ projectKey: project.projectKey, error: errorMsg });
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

    this.invalidateStatsCache();
    return { synced: totalSynced, projects: syncedProjects, errors };
  }

  /** Sync a single project by key (per-project sync button). */
  async syncProject(projectKey: string, userId: string, userRole: string): Promise<{ synced: number; errors: { projectKey: string; error: string }[] }> {
    const result = await this.syncTickets(userId, userRole, [projectKey.toUpperCase()], true);
    return { synced: result.synced, errors: result.errors };
  }

  async validateToken(userId: string): Promise<{ valid: boolean; message: string }> {
    const jiraCreds = await this.usersService.getDecryptedJiraToken(userId);
    if (!jiraCreds) {
      return { valid: false, message: 'No Jira API token configured' };
    }

    try {
      const baseUrl = await this.resolveJiraBaseUrl();
      if (!baseUrl) {
        return {
          valid: false,
          message: 'Jira base URL is not configured. Set JIRA_BASE_URL or add a Jira project with a Jira URL first.',
        };
      }

      const response = await fetch(`${baseUrl}/rest/api/3/myself`, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${jiraCreds.email}:${jiraCreds.token}`).toString('base64')}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        const data = await response.json();
        return { valid: true, message: `Authenticated as ${data.displayName}` };
      }

      return { valid: false, message: `Jira returned status ${response.status}` };
    } catch (error: any) {
      return { valid: false, message: `Connection failed: ${error.message}` };
    }
  }

  private async resolveJiraBaseUrl(): Promise<string> {
    const configuredBaseUrl = this.configService.get<string>('jira.baseUrl', '').trim();
    if (configuredBaseUrl) {
      return configuredBaseUrl.replace(/\/$/, '');
    }

    const projectWithUrl = await this.projectRepository.findOne({
      where: {},
      order: { createdAt: 'DESC' },
    });

    return projectWithUrl?.jiraUrl?.trim().replace(/\/$/, '') || '';
  }

  async updateTicketContent(
    ticketId: string,
    updates: { description?: string },
  ): Promise<JiraTicket> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket ${ticketId} not found`);
    }
    if (updates.description !== undefined) {
      ticket.description = updates.description;
    }
    return this.ticketRepository.save(ticket);
  }

  async updateParsedFields(
    ticketId: string,
    parsedFields: Record<string, any>,
  ): Promise<JiraTicket> {
    const ticket = await this.getTicketById(ticketId);

    ticket.parsedFields = parsedFields;
    ticket.module = parsedFields.module || ticket.module;
    ticket.acceptanceCriteria = parsedFields.acceptanceCriteria || ticket.acceptanceCriteria;
    ticket.status = JiraTicketStatus.READY_FOR_GENERATION;
    ticket.parsedAt = new Date();

    const saved = await this.ticketRepository.save(ticket);
    this.invalidateStatsCache();
    return saved;
  }

  private invalidateStatsCache() {
    this.statsCache = null;
  }

  // ─── Webhook Management ─────────────────────────────────

  async listWebhooks(): Promise<JiraWebhook[]> {
    return this.webhookRepository.find({ order: { createdAt: 'DESC' } });
  }

  async registerWebhook(
    dto: RegisterWebhookDto,
    userId: string,
  ): Promise<JiraWebhook> {
    const secret = randomBytes(32).toString('hex');
    const webhook = this.webhookRepository.create({
      name: dto.name,
      events: dto.events,
      projectKey: dto.projectKey ?? null,
      secret,
      callbackUrl: '',
      active: true,
      createdBy: userId,
      triggerCount: 0,
      lastTriggeredAt: null,
    });

    const saved = await this.webhookRepository.save(webhook);

    const appBaseUrl = this.configService.get<string>('APP_BASE_URL', 'http://localhost:3000');
    saved.callbackUrl = `${appBaseUrl}/api/v1/jira/webhooks/receive/${saved.id}`;
    await this.webhookRepository.save(saved);

    this.logger.log(`Webhook registered: ${saved.name} (${saved.id})`);
    return saved;
  }

  async updateWebhook(id: string, dto: UpdateWebhookDto): Promise<JiraWebhook> {
    const webhook = await this.webhookRepository.findOne({ where: { id } });
    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }

    if (dto.name !== undefined) webhook.name = dto.name;
    if (dto.events !== undefined) webhook.events = dto.events;
    if (dto.active !== undefined) webhook.active = dto.active;
    if (dto.projectKey !== undefined) webhook.projectKey = dto.projectKey;

    return this.webhookRepository.save(webhook);
  }

  async deleteWebhook(id: string): Promise<void> {
    const webhook = await this.webhookRepository.findOne({ where: { id } });
    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }
    await this.webhookRepository.remove(webhook);
    this.logger.log(`Webhook deleted: ${webhook.name} (${id})`);
  }

  async handleWebhookEvent(
    webhookId: string,
    body: Record<string, unknown>,
    signature?: string,
  ): Promise<{ accepted: boolean; message: string }> {
    const webhook = await this.webhookRepository.findOne({ where: { id: webhookId } });

    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }

    if (!webhook.active) {
      return { accepted: false, message: 'Webhook is disabled' };
    }

    if (signature) {
      const expected = createHmac('sha256', webhook.secret)
        .update(JSON.stringify(body))
        .digest('hex');
      const sig = signature.replace(/^sha256=/, '');
      try {
        const valid = timingSafeEqual(
          Buffer.from(sig, 'hex'),
          Buffer.from(expected, 'hex'),
        );
        if (!valid) {
          throw new UnauthorizedException('Invalid webhook signature');
        }
      } catch {
        throw new UnauthorizedException('Invalid webhook signature');
      }
    }

    webhook.lastTriggeredAt = new Date();
    webhook.triggerCount += 1;
    await this.webhookRepository.save(webhook);

    const webhookEvent = (body.webhookEvent as string) ?? '';
    this.logger.debug(`Webhook ${webhook.name} received event: ${webhookEvent}`);

    if (!webhook.events.includes(webhookEvent)) {
      return { accepted: true, message: `Event ${webhookEvent} not subscribed — skipped` };
    }

    if (
      webhookEvent === 'jira:issue_created' ||
      webhookEvent === 'jira:issue_updated'
    ) {
      await this.processWebhookIssue(webhook, body);
    }

    return { accepted: true, message: 'Event processed' };
  }

  // ─── Private Helpers ───────────────────────────────────────

  private async processWebhookIssue(
    webhook: JiraWebhook,
    body: Record<string, unknown>,
  ): Promise<void> {
    const issue = body.issue as Record<string, unknown> | undefined;
    if (!issue) {
      this.logger.warn('Webhook payload missing "issue" field');
      return;
    }

    const key = issue.key as string;
    const fields = issue.fields as Record<string, unknown> | undefined;
    const projectKey = (fields?.project as Record<string, unknown>)?.key as string | undefined;
    const issueType = (fields?.issuetype as Record<string, unknown>)?.name as string | undefined;
    const jiraStatus = (fields?.status as Record<string, unknown>)?.name as string | undefined;

    if (!projectKey) {
      this.logger.warn(`Webhook issue ${key}: missing project key`);
      return;
    }

    if (webhook.projectKey && webhook.projectKey !== projectKey) {
      return;
    }

    const project = await this.projectRepository.findOne({ where: { projectKey } });
    if (!project) {
      this.logger.debug(`Webhook issue ${key}: project ${projectKey} not monitored — skipped`);
      return;
    }

    // Check project config filters
    const config = await this.getProjectConfig(projectKey);
    const passesIssueTypeFilter =
      config.allowedIssueTypes.length === 0 ||
      (issueType && config.allowedIssueTypes.includes(issueType));
    const passesStatusFilter =
      config.triggerStatuses.length === 0 ||
      (jiraStatus && config.triggerStatuses.includes(jiraStatus));

    if (!passesIssueTypeFilter || !passesStatusFilter) {
      this.logger.debug(
        `Webhook issue ${key}: filtered out (issueType=${issueType}, status=${jiraStatus})`,
      );
      return;
    }

    const result = await this.dedupService.deduplicate([issue], project.id, webhook.createdBy);

    const total = result.newTickets.length + result.updatedTickets.length;
    if (total > 0) {
      await this.notificationsService.send(
        webhook.createdBy,
        NotificationType.TICKET_DETECTED,
        'Webhook: Ticket Detected',
        `Jira webhook received ${key} (${result.newTickets.length} new, ${result.updatedTickets.length} updated).`,
        { source: 'webhook', jiraKey: key },
      );

      // Auto-generate if configured
      if (config.autoGenerate) {
        const webhookUser = await this.usersService.findById(webhook.createdBy).catch(() => null);
        const webhookUserRole = webhookUser?.role ?? 'qa_lead';
        const tickets = [...result.newTickets, ...result.updatedTickets];
        for (const ticket of tickets) {
          try {
            await this.generatorService.queueGeneration(
              { ticketIds: [ticket.id], options: { testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'], priority: 'normal' } },
              webhook.createdBy,
              webhookUserRole,
            );
            this.logger.log(`Auto-queued generation for webhook ticket ${ticket.jiraKey}`);
          } catch (err: any) {
            this.logger.warn(`Auto-generation failed for ${ticket.jiraKey}: ${err.message}`);
          }
        }
      }
    }
  }

  /**
   * Fetch issues from Jira Cloud REST API v3 with optional JQL filters.
   */
  private async fetchJiraIssues(
    projectKey: string,
    jiraUrl: string,
    email: string,
    apiToken: string,
    allowedIssueTypes: string[] = [],
    triggerStatuses: string[] = [],
    fullSync?: boolean,
  ): Promise<any[]> {
    const lookbackMinutes = this.configService.get<number>('jira.pollLookbackMinutes', 3);
    const maxResults = this.configService.get<number>('jira.maxResultsPerPoll', 50);
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);

    const normalizedUrl = jiraUrl.replace(/\/$/, '');

    if (!normalizedUrl) {
      this.logger.error(`Jira URL is empty for project ${projectKey}. Cannot fetch issues.`);
      return [];
    }

    let jql = fullSync
      ? `project = ${projectKey}`
      : `project = ${projectKey} AND updated >= "-${lookbackMinutes}m"`;
    if (allowedIssueTypes.length > 0) {
      const types = allowedIssueTypes.map((t) => `"${t}"`).join(',');
      jql += ` AND issuetype IN (${types})`;
    }
    if (triggerStatuses.length > 0) {
      const statuses = triggerStatuses.map((s) => `"${s}"`).join(',');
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
    ];

    const queryParams = new URLSearchParams();
    queryParams.append('jql', jql);
    queryParams.append('maxResults', String(maxResults));
    fields.forEach((field) => queryParams.append('fields', field));

    const url = `${normalizedUrl}/rest/api/3/search/jql?${queryParams.toString()}`;

    this.logger.log(`Jira search: GET ${url}`);

    const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      const responseText = await response.text();

      if (!response.ok) {
        this.logger.error(`Jira API error [${response.status}] for ${projectKey}: ${responseText.substring(0, 500)}`);
        throw new Error(`Jira API returned ${response.status}: ${response.statusText}`);
      }

      const data = JSON.parse(responseText);
      this.logger.log(`Jira API full response: ${responseText.substring(0, 1000)}`);
      this.logger.log(`Jira API response for ${projectKey}: total=${data.total ?? 'N/A'}, issues=${Array.isArray(data.issues) ? data.issues.length : 'missing'}, keys=${JSON.stringify(Object.keys(data))}`);

      if (!Array.isArray(data.issues)) {
        this.logger.warn(`Jira response has no 'issues' array for ${projectKey}. Full response (first 500 chars): ${responseText.substring(0, 500)}`);
        return [];
      }

      if (data.issues.length === 0) {
        const diagnostic = await this.diagnoseEmptySearchResult(normalizedUrl, projectKey, authHeader, timeoutMs);
        if (diagnostic.projectStatus === 404) {
          throw new Error(
            `Jira project '${projectKey}' is not accessible for this account (project not found). Verify the configured Jira project key.`,
          );
        }
        if (diagnostic.browsePermission === 'denied') {
          throw new Error(
            `Jira project '${projectKey}' is not visible to this account (BROWSE_PROJECTS denied).`,
          );
        }
      }

      return data.issues;
    } catch (error: any) {
      this.logger.error(`Jira API call failed for ${projectKey}: ${error.message}`);
      throw error;
    }
  }

  private async diagnoseEmptySearchResult(
    normalizedUrl: string,
    projectKey: string,
    authHeader: string,
    timeoutMs: number,
  ): Promise<{ projectStatus: number; browsePermission: 'granted' | 'denied' | 'unknown' }> {
    try {
      const [projectRes, permissionsRes] = await Promise.all([
        fetch(`${normalizedUrl}/rest/api/3/project/${encodeURIComponent(projectKey)}`, {
          method: 'GET',
          headers: {
            Authorization: authHeader,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(timeoutMs),
        }),
        fetch(
          `${normalizedUrl}/rest/api/3/mypermissions?projectKey=${encodeURIComponent(projectKey)}&permissions=BROWSE_PROJECTS`,
          {
            method: 'GET',
            headers: {
              Authorization: authHeader,
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(timeoutMs),
          },
        ),
      ]);

      const projectText = await projectRes.text();
      const permissionsText = await permissionsRes.text();

      let browsePermission: 'granted' | 'denied' | 'unknown' = 'unknown';
      try {
        const parsed = JSON.parse(permissionsText);
        const hasBrowse = parsed?.permissions?.BROWSE_PROJECTS?.havePermission;
        if (typeof hasBrowse === 'boolean') {
          browsePermission = hasBrowse ? 'granted' : 'denied';
        }
      } catch {
        // Ignore parse error; raw payload is still logged below.
      }

      this.logger.warn(
        `Jira empty-result diagnostics for ${projectKey}: projectStatus=${projectRes.status}, browsePermission=${browsePermission}, projectPayload=${projectText.substring(0, 300)}, permissionsPayload=${permissionsText.substring(0, 300)}`,
      );

      return { projectStatus: projectRes.status, browsePermission };
    } catch (diagError: any) {
      this.logger.warn(`Failed empty-result diagnostics for ${projectKey}: ${diagError.message}`);
      return { projectStatus: 0, browsePermission: 'unknown' };
    }
  }
}
