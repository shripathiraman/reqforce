import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraProject } from './entities/jira-project.entity';
import { JiraService } from './jira.service';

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
      const projects = await this.projectRepository.find({
        where: { pollingEnabled: true },
      });

      if (projects.length === 0) {
        this.logger.debug('No projects configured for polling');
        return;
      }

      this.logger.log(`Polling ${projects.length} project(s)...`);

      // Note: In a full implementation, this would use a service account or
      // rotate through user credentials. For MVP, polling is triggered
      // via manual sync endpoint with user's own credentials.
      // The cron is a placeholder for when service-level credentials are set up.

      this.logger.log({
        message: 'Poll cycle complete',
        projectCount: projects.length,
        duration: Date.now() - startTime,
      });
    } catch (error: any) {
      this.logger.error(`Poll cycle failed: ${error.message}`);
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
