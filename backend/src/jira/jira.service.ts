import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomBytes, createHmac, timingSafeEqual } from 'crypto';
import { JiraProject } from './entities/jira-project.entity';
import { JiraTicket, JiraTicketStatus } from './entities/jira-ticket.entity';
import { JiraWebhook } from './entities/jira-webhook.entity';
import { JiraDedupService } from './jira-dedup.service';
import { AddProjectDto } from './dto/add-project.dto';
import { TicketFilterDto } from './dto/ticket-filter.dto';
import { RegisterWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';

/**
 * Jira Service
 *
 * Core Jira integration logic (per backend.md Section 3.3, 4.1):
 * - Fetches tickets from Jira Cloud REST API v3
 * - Manages configured projects
 * - Delegates deduplication and parsing
 */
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
    private readonly dedupService: JiraDedupService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
  ) { }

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
    await this.projectRepository.remove(project);
    this.logger.log(`Project removed: ${project.projectKey}`);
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

    // Build externalUrl from project's jiraUrl + ticket key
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

    // Enrich with project data (same as getTickets)
    const project = ticket.projectId
      ? await this.projectRepository.findOne({ where: { id: ticket.projectId } })
      : null;

    return {
      ...ticket,
      projectKey: project?.projectKey || null,
      externalUrl: project?.jiraUrl
        ? `${project.jiraUrl.replace(/\/$/, '')}/browse/${ticket.jiraKey}`
        : null,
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

  /**
   * Sync tickets from Jira Cloud for specified or all projects.
   * Uses user's encrypted Jira API token for authentication.
   */
  async syncTickets(
    userId: string,
    projectKeys?: string[],
  ): Promise<{ synced: number; projects: string[] }> {
    let projects: JiraProject[];

    if (projectKeys && projectKeys.length > 0) {
      projects = await this.projectRepository
        .createQueryBuilder('p')
        .where('p.project_key IN (:...keys)', { keys: projectKeys })
        .getMany();
    } else {
      // Manual sync: fetch ALL configured projects (pollingEnabled is for automatic polling only)
      projects = await this.projectRepository.find();
    }

    if (projects.length === 0) {
      throw new BadRequestException('No projects configured for syncing');
    }

    // Get user's Jira credentials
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
    this.logger.debug(`User credentials: email=${jiraCreds.email}`);

    for (const project of projects) {
      try {
        this.logger.debug(`Fetching issues for project ${project.projectKey} from ${project.jiraUrl}`);

        const issues = await this.fetchJiraIssues(
          project.projectKey,
          project.jiraUrl,
          jiraCreds.email,
          jiraCreds.token,
        );

        this.logger.debug(`Fetched ${issues.length} issues for ${project.projectKey}`);

        const result = await this.dedupService.deduplicate(
          issues,
          project.id,
          userId,
        );

        totalSynced += result.newTickets.length + result.updatedTickets.length;
        syncedProjects.push(project.projectKey);

        this.logger.log({
          message: `Sync complete for ${project.projectKey}`,
          new: result.newTickets.length,
          updated: result.updatedTickets.length,
          skipped: result.skippedCount,
        });
      } catch (error: any) {
        const errorMsg = error.message || JSON.stringify(error);
        this.logger.error(`Failed to sync project ${project.projectKey}: ${errorMsg}`, error.stack);
        errors.push({ projectKey: project.projectKey, error: errorMsg });
      }
    }

    if (errors.length > 0) {
      this.logger.warn(`Sync completed with ${errors.length} error(s):`, errors);
    }

    // Send notification if new tickets were detected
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
    return { synced: totalSynced, projects: syncedProjects };
  }

  /**
   * Validate a user's Jira API token by making a test API call.
   */
  async validateToken(userId: string): Promise<{ valid: boolean; message: string }> {
    const jiraCreds = await this.usersService.getDecryptedJiraToken(userId);
    if (!jiraCreds) {
      return { valid: false, message: 'No Jira API token configured' };
    }

    try {
      const baseUrl = this.configService.get<string>('jira.baseUrl', '');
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

  /**
   * Update a ticket's parsed fields and status after parsing.
   */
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
      callbackUrl: '', // placeholder — set after save so we have the id
      active: true,
      createdBy: userId,
      triggerCount: 0,
      lastTriggeredAt: null,
    });

    const saved = await this.webhookRepository.save(webhook);

    // Build callback URL using the app's base URL
    const appBaseUrl = this.configService.get<string>(
      'APP_BASE_URL',
      'http://localhost:3000',
    );
    saved.callbackUrl = `${appBaseUrl}/api/v1/jira/webhooks/receive/${saved.id}`;
    await this.webhookRepository.save(saved);

    this.logger.log(`Webhook registered: ${saved.name} (${saved.id})`);
    return saved;
  }

  async updateWebhook(
    id: string,
    dto: UpdateWebhookDto,
  ): Promise<JiraWebhook> {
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

  /**
   * Process an incoming webhook event from Jira.
   * Verifies HMAC signature, routes event to dedup service.
   */
  async handleWebhookEvent(
    webhookId: string,
    body: Record<string, unknown>,
    signature?: string,
  ): Promise<{ accepted: boolean; message: string }> {
    const webhook = await this.webhookRepository.findOne({
      where: { id: webhookId },
    });

    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }

    if (!webhook.active) {
      return { accepted: false, message: 'Webhook is disabled' };
    }

    // Verify HMAC signature if header present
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

    // Update trigger stats
    webhook.lastTriggeredAt = new Date();
    webhook.triggerCount += 1;
    await this.webhookRepository.save(webhook);

    // Determine event type from Jira payload
    const webhookEvent = (body.webhookEvent as string) ?? '';
    this.logger.debug(`Webhook ${webhook.name} received event: ${webhookEvent}`);

    // Check if this event type is registered
    if (!webhook.events.includes(webhookEvent)) {
      return { accepted: true, message: `Event ${webhookEvent} not subscribed — skipped` };
    }

    // Route issue events through deduplication
    if (
      webhookEvent === 'jira:issue_created' ||
      webhookEvent === 'jira:issue_updated'
    ) {
      await this.processWebhookIssue(webhook, body);
    }

    return { accepted: true, message: 'Event processed' };
  }

  // ─── Private Helpers ───────────────────────────────────────

  /**
   * Process a single issue from an incoming webhook payload.
   */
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
    const projectKey =
      (fields?.project as Record<string, unknown>)?.key as string | undefined;

    if (!projectKey) {
      this.logger.warn(`Webhook issue ${key}: missing project key`);
      return;
    }

    // If webhook is scoped to a project, check match
    if (webhook.projectKey && webhook.projectKey !== projectKey) {
      return;
    }

    // Look up the project in our DB
    const project = await this.projectRepository.findOne({
      where: { projectKey },
    });
    if (!project) {
      this.logger.debug(`Webhook issue ${key}: project ${projectKey} not monitored — skipped`);
      return;
    }

    // Deduplicate using existing service (pass as single-item array)
    const result = await this.dedupService.deduplicate(
      [issue],
      project.id,
      webhook.createdBy,
    );

    const total = result.newTickets.length + result.updatedTickets.length;
    if (total > 0) {
      await this.notificationsService.send(
        webhook.createdBy,
        NotificationType.TICKET_DETECTED,
        'Webhook: Ticket Detected',
        `Jira webhook received ${key} (${result.newTickets.length} new, ${result.updatedTickets.length} updated).`,
        { source: 'webhook', jiraKey: key },
      );
    }
  }

  /**
   * Fetch issues from Jira Cloud REST API v3.
   *
   * JQL: "project = PROJ AND updated >= -3m ORDER BY updated DESC"
   */
  private async fetchJiraIssues(
    projectKey: string,
    jiraUrl: string,
    email: string,
    apiToken: string,
  ): Promise<any[]> {
    const lookbackMinutes = this.configService.get<number>('jira.pollLookbackMinutes', 3);
    const maxResults = this.configService.get<number>('jira.maxResultsPerPoll', 50);
    const timeoutMs = this.configService.get<number>('jira.requestTimeoutMs', 15000);

    // Normalize URL by removing trailing slash
    const normalizedUrl = jiraUrl.replace(/\/$/, '');
    const url = `${normalizedUrl}/rest/api/3/search/jql`;

    // JQL with project key and lookback window
    const jql = `project = "${projectKey}" AND updated >= "-${lookbackMinutes}m" ORDER BY updated DESC`;

    const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jql,
          maxResults,
          fields: [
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
            'customfield_10074', // acceptanceCriteria
            'customfield_10109', // Acceptance Criteria
            'customfield_10020', // Sprint
            'customfield_10016', // Story point estimate
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const responseText = await response.text();
        this.logger.error(`Jira API error response: ${responseText.substring(0, 200)}`);
        throw new Error(`Jira API returned ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      return data.issues || [];
    } catch (error: any) {
      this.logger.error(`Jira API call failed for ${projectKey}: ${error.message}`);
      throw error;
    }
  }
}
