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
import { ProjectMember } from './entities/project-member.entity';
import { JiraSyncService } from './jira-sync.service';
import { JiraDedupService } from './jira-dedup.service';
import { AddProjectDto } from './dto/add-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { TicketFilterDto } from './dto/ticket-filter.dto';
import { RegisterWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';
import { UsersService } from '../../identity/users/users.service';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';
import { GeneratorService } from '../generator/generator.service';
import { RequirementScoringService } from '../requirement-scoring/requirement-scoring.service';
import { getRequirementScoreLabel } from './entities/jira-ticket.entity';
import { SettingsService } from '../../platform/settings/settings.service';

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
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepository: Repository<ProjectMember>,
    private readonly dedupService: JiraDedupService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => JiraSyncService))
    private readonly jiraSyncService: JiraSyncService,
    @Inject(forwardRef(() => GeneratorService))
    private readonly generatorService: GeneratorService,
    @Optional()
    @Inject(forwardRef(() => RequirementScoringService))
    private readonly requirementScoringService: RequirementScoringService | null,
    private readonly settingsService: SettingsService,
  ) {}

  // ─── Project Management ────────────────────────────────────

  async getProjects(): Promise<(JiraProject & { ticketCount: number; lastSyncedAt: Date | null })[]> {
    const projects = await this.projectRepository.find({ order: { createdAt: 'DESC' } });

    return Promise.all(
      projects.map(async (project) => {
        const [ticketCount, lastSyncedRaw] = await Promise.all([
          this.ticketRepository.count({ where: { projectId: project.id } }),
          this.ticketRepository
            .createQueryBuilder('t')
            .select('MAX(t.fetched_at)', 'lastSyncedAt')
            .where('t.project_id = :id', { id: project.id })
            .getRawOne(),
        ]);
        return Object.assign(project, {
          ticketCount,
          lastSyncedAt: lastSyncedRaw?.lastSyncedAt ? new Date(lastSyncedRaw.lastSyncedAt) : null,
        });
      }),
    );
  }

  // ─── Project Members ───────────────────────────────────────

  async getProjectMembers(projectKey: string): Promise<{ userId: string; addedAt: Date }[]> {
    const members = await this.projectMemberRepository.find({
      where: { projectKey: projectKey.toUpperCase() },
      order: { addedAt: 'ASC' },
    });
    return members.map((m) => ({ userId: m.userId, addedAt: m.addedAt }));
  }

  async addProjectMember(projectKey: string, userId: string, addedBy: string): Promise<void> {
    const upper = projectKey.toUpperCase();
    const project = await this.projectRepository.findOne({ where: { projectKey: upper } });
    if (!project) throw new NotFoundException(`Project ${upper} not found`);

    const existing = await this.projectMemberRepository.findOne({ where: { projectKey: upper, userId } });
    if (existing) return; // already a member — idempotent

    const member = this.projectMemberRepository.create({ projectKey: upper, userId, addedBy });
    await this.projectMemberRepository.save(member);
  }

  async removeProjectMember(projectKey: string, userId: string): Promise<void> {
    const upper = projectKey.toUpperCase();
    await this.projectMemberRepository.delete({ projectKey: upper, userId });
  }

  async getUserProjectKeys(userId: string, userRole: string): Promise<string[] | null> {
    // Admins and qa_leads see all projects (null = no restriction)
    if (userRole === 'admin' || userRole === 'qa_lead') return null;
    const members = await this.projectMemberRepository.find({ where: { userId } });
    return members.map((m) => m.projectKey);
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
    if (dto.pollingEnabled !== undefined) project.pollingEnabled = dto.pollingEnabled;
    if (keyChanged) project.projectKey = newProjectKey;

    if (keyChanged) {
      const queryRunner = this.projectRepository.manager.connection.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();

      try {
        await queryRunner.manager.save(JiraProject, project);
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



  // ─── Ticket Queries ────────────────────────────────────────

  async getTickets(filters: TicketFilterDto, userId?: string, userRole?: string) {
    this.logger.debug(`Fetching tickets with filters: ${JSON.stringify(filters)}, userId: ${userId}, userRole: ${userRole}`);
    const qb = this.ticketRepository.createQueryBuilder('t');

    // Restrict to projects the user is a member of (non-admin/qa_lead roles)
    if (userId && userRole) {
      const allowedKeys = await this.getUserProjectKeys(userId, userRole);
      if (allowedKeys !== null) {
        if (allowedKeys.length === 0) {
          return { data: [], pagination: { page: filters.page || 1, pageSize: filters.pageSize || 20, total: 0, totalPages: 0 } };
        }
        qb.innerJoin(JiraProject, 'pm_proj', 'pm_proj.id = t.projectId')
          .andWhere('pm_proj.projectKey IN (:...allowedKeys)', { allowedKeys });
      }
    }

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
      qb.andWhere('t.issueType ILIKE :issueType', { issueType: filters.issueType });
    }

    if (filters.search) {
      qb.andWhere(
        '(t.summary ILIKE :search OR t.description ILIKE :search OR t.jiraKey ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    if (filters.reqScoreLabel) {
      switch (filters.reqScoreLabel) {
        case 'Auto-Generate Ready':
          qb.andWhere('t.requirementScore IS NOT NULL AND t.requirementScorePct >= 80');
          break;
        case 'Needs Improvement':
          qb.andWhere('t.requirementScore IS NOT NULL AND t.requirementScorePct >= 60 AND t.requirementScorePct < 80');
          break;
        case 'Poor':
          qb.andWhere('t.requirementScore IS NOT NULL AND t.requirementScorePct < 60');
          break;
        case 'Unscored':
          qb.andWhere('t.requirementScore IS NULL');
          break;
      }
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

    const baseUrl = await this.resolveJiraBaseUrl();
    const data = rawData.map((ticket) => {
      return {
        ...ticket,
        projectKey: projectMap.get(ticket.projectId)?.projectKey || null,
        externalUrl: baseUrl ? `${baseUrl}/browse/${ticket.jiraKey}` : null,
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

    const baseUrl = await this.resolveJiraBaseUrl();
    return {
      ...ticket,
      projectKey: project?.projectKey || null,
      externalUrl: baseUrl
        ? `${baseUrl}/browse/${ticket.jiraKey}`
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



  async validateToken(userId: string): Promise<{ valid: boolean; message: string }> {
    // Prefer workspace service account; fall back to per-user token
    const workspace = await this.settingsService.getJiraWorkspaceCredentials();
    const userCreds = await this.usersService.getDecryptedJiraToken(userId);

    let email: string;
    let token: string;
    let source: 'workspace' | 'personal';

    if (workspace) {
      email = workspace.email;
      token = workspace.token;
      source = 'workspace';
    } else if (userCreds) {
      email = userCreds.email;
      token = userCreds.token;
      source = 'personal';
    } else {
      return { valid: false, message: 'No Jira credentials configured. Add a workspace service account in Settings → Jira, or save a personal token.' };
    }

    try {
      const baseUrl = await this.resolveJiraBaseUrl();
      if (!baseUrl) {
        return {
          valid: false,
          message: 'Jira base URL is not configured. Set it in Settings → Jira or add a Jira project first.',
        };
      }

      const response = await fetch(`${baseUrl}/rest/api/3/myself`, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        const data = await response.json();
        const label = source === 'workspace' ? 'workspace service account' : 'personal token';
        return { valid: true, message: `Authenticated as ${data.displayName} (${label})` };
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

    // Check workspace settings configured via the UI
    const workspace = await this.settingsService.getJiraWorkspaceCredentials();
    if (workspace?.jiraBaseUrl) {
      return workspace.jiraBaseUrl.replace(/\/$/, '');
    }

    return '';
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
    userId?: string,
    userRole?: string,
    skipScoringTrigger = false,
  ): Promise<JiraTicket> {
    const ticket = await this.getTicketById(ticketId);

    ticket.parsedFields = parsedFields;
    ticket.module = parsedFields.module || ticket.module;
    ticket.acceptanceCriteria = parsedFields.acceptanceCriteria || ticket.acceptanceCriteria;
    ticket.status = JiraTicketStatus.SCORING;
    ticket.parsedAt = new Date();

    const saved = await this.ticketRepository.save(ticket);
    this.invalidateStatsCache();

    // Immediately trigger scoring after successful parse (unless skipped)
    if (!skipScoringTrigger && userId && userRole && this.requirementScoringService) {
      setImmediate(async () => {
        try {
          await this.requirementScoringService!.scoreTicket(ticketId, userId, userRole);
        } catch (err: any) {
          this.logger.warn(`Background scoring failed for ${ticketId}: ${err.message}`);
        }
      });
    }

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
    const config = await this.jiraSyncService.getProjectSyncConfig(projectKey);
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

    const result = await this.dedupService.deduplicate([issue], project, webhook.createdBy);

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
      if (config.syncMode === 'auto') {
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



  // ─── Ticket Workflow Actions ───────────────────────────────

  async reviewTicket(
    ticketId: string,
    decision: 'approved' | 'rejected',
    comment: string | undefined,
    userId: string,
    userRole: string,
  ): Promise<JiraTicket> {
    const ticket = await this.getTicketById(ticketId);
    if (ticket.status !== JiraTicketStatus.REVIEW_REQUIRED) {
      throw new BadRequestException(`Ticket is not in REVIEW_REQUIRED status (current: ${ticket.status})`);
    }

    if (decision === 'approved') {
      ticket.status = JiraTicketStatus.GENERATION_QUEUED;
      await this.ticketRepository.save(ticket);
      await this.generatorService.queueGeneration(
        {
          ticketIds: [ticketId],
          options: { testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'], priority: 'normal' },
        },
        userId,
        userRole,
      );
    } else {
      ticket.status = JiraTicketStatus.REJECTED;
      await this.ticketRepository.save(ticket);
    }

    this.invalidateStatsCache();
    return ticket;
  }

  async cancelTicket(ticketId: string): Promise<JiraTicket> {
    const cancellableStatuses: JiraTicketStatus[] = [
      JiraTicketStatus.READY_FOR_PARSING,
      JiraTicketStatus.PARSING,
      JiraTicketStatus.SCORING,
      JiraTicketStatus.REVIEW_REQUIRED,
      JiraTicketStatus.GENERATION_QUEUED,
      JiraTicketStatus.GENERATING,
    ];
    const ticket = await this.getTicketById(ticketId);
    if (!cancellableStatuses.includes(ticket.status)) {
      throw new BadRequestException(`Cannot cancel ticket in status: ${ticket.status}`);
    }
    ticket.status = JiraTicketStatus.CANCELLED;
    const saved = await this.ticketRepository.save(ticket);
    this.invalidateStatsCache();
    return saved;
  }

  async reprocessTicket(ticketId: string): Promise<JiraTicket> {
    const reprocessableStatuses: JiraTicketStatus[] = [
      JiraTicketStatus.GENERATED,
      JiraTicketStatus.NEEDS_FIX,
    ];
    const ticket = await this.getTicketById(ticketId);
    if (!reprocessableStatuses.includes(ticket.status)) {
      throw new BadRequestException(`Cannot reprocess ticket in status: ${ticket.status}`);
    }

    ticket.parsedFields = null;
    ticket.requirementScore = null;
    ticket.requirementScorePct = null;
    ticket.requirementEvaluation = null;
    ticket.parseRetryCount = 0;
    ticket.scoreRetryCount = 0;
    ticket.lastError = null;
    // Transit through REPROCESSING_REQUIRED then auto-reset to READY_FOR_PARSING
    ticket.status = JiraTicketStatus.READY_FOR_PARSING;
    const saved = await this.ticketRepository.save(ticket);
    this.invalidateStatsCache();
    return saved;
  }

  async requeueTicket(
    ticketId: string,
    userId: string,
    userRole: string,
  ): Promise<JiraTicket> {
    const ticket = await this.getTicketById(ticketId);
    if (ticket.status !== JiraTicketStatus.NEEDS_FIX) {
      throw new BadRequestException(`Ticket is not in NEEDS_FIX status (current: ${ticket.status})`);
    }
    if (!ticket.parsedFields) {
      throw new BadRequestException('Cannot re-queue: ticket has no parsedFields. Use reprocess instead.');
    }

    ticket.status = JiraTicketStatus.GENERATION_QUEUED;
    ticket.lastError = null;
    await this.ticketRepository.save(ticket);

    await this.generatorService.queueGeneration(
      {
        ticketIds: [ticketId],
        options: { testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'], priority: 'normal' },
      },
      userId,
      userRole,
    );

    this.invalidateStatsCache();
    return ticket;
  }
}
