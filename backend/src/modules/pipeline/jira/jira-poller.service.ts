import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraProject } from './entities/jira-project.entity';
import { JiraService } from './jira.service';
import { JiraSyncService } from './jira-sync.service';
import { UsersService } from '../../identity/users/users.service';

/**
 * Jira Poller Service
 *
 * Scheduled cron job that polls Jira every 2 minutes (per backend.md Section 4.1).
 *
 * Flow:
 *   Step 1: Cron triggers every 2 minutes
 *   Step 2: For each configured project with polling enabled
 *   Step 3: Calls JiraService.syncTickets() which handles API call + dedup
 *   Step 4: New/updated tickets are auto-parsed by ParserService (when wired)
 *   Step 5: Notifications sent to connected users
 */
@Injectable()
export class JiraPollerService {
  private readonly logger = new Logger(JiraPollerService.name);
  private isPolling = false;

  constructor(
    @InjectRepository(JiraProject)
    private readonly projectRepository: Repository<JiraProject>,
    private readonly jiraService: JiraService,
    private readonly jiraSyncService: JiraSyncService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Polls Jira every 2 minutes for configured projects.
   *
   * Uses the first admin user's Jira credentials for polling.
   * In production, this should use a service account.
   */
  @Cron('*/2 * * * *', {
    name: 'jira_poller',
    disabled: process.env.NODE_ENV === 'test',
  })
  async handlePoll(): Promise<void> {
    if (this.isPolling) {
      this.logger.warn('Previous poll still running, skipping');
      return;
    }

    this.isPolling = true;
    const startTime = Date.now();

    try {
      // Find a user to attribute background syncs to
      const admin = await this.usersService.findFirstAdmin();
      const userId = admin?.id || '00000000-0000-0000-0000-000000000000'; // System default
      const userRole = admin?.role || 'admin';

      // Find all projects with polling enabled
      const projects = await this.projectRepository.find({ where: { pollingEnabled: true } });
      
      if (projects.length === 0) {
        this.logger.debug('No projects configured for polling.');
        return;
      }

      this.logger.log(`Polling ${projects.length} project(s)...`);
      
      const projectKeys = projects.map(p => p.projectKey);
      const result = await this.jiraSyncService.syncTickets(userId, userRole, projectKeys);

      if (result.synced > 0) {
        this.logger.log(`Poll complete. Synced ${result.synced} ticket(s) across ${result.projects.join(', ')}`);
      } else if (result.errors.length > 0) {
        this.logger.warn(`Poll finished with errors: ${JSON.stringify(result.errors)}`);
      } else {
        this.logger.log('Poll complete. No new or updated tickets found.');
      }
    } catch (error: any) {
      this.logger.error(`Scheduled polling failed: ${error.message}`, error.stack);
    } finally {
      this.isPolling = false;
    }
  }

  /**
   * Check if the poller is currently running.
   */
  isCurrentlyPolling(): boolean {
    return this.isPolling;
  }
}
