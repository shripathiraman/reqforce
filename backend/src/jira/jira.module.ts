import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { JiraController } from './jira.controller';
import { JiraTicketsController } from './jira-tickets.controller';
import { JiraWebhookController } from './jira-webhook.controller';
import { JiraService } from './jira.service';
import { JiraPollerService } from './jira-poller.service';
import { JiraDedupService } from './jira-dedup.service';
import { JiraProject } from './entities/jira-project.entity';
import { JiraTicket } from './entities/jira-ticket.entity';
import { JiraWebhook } from './entities/jira-webhook.entity';
import { JiraProjectConfig } from './entities/jira-project-config.entity';
import { UsersModule } from '../users/users.module';
import { AuditModule } from '../audit/audit.module';
import { GeneratorModule } from '../generator/generator.module';
import { RequirementScoringModule } from '../requirement-scoring/requirement-scoring.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([JiraProject, JiraTicket, JiraWebhook, JiraProjectConfig]),
    ScheduleModule.forRoot(),
    UsersModule,
    AuditModule,
    forwardRef(() => GeneratorModule),
    forwardRef(() => RequirementScoringModule),
  ],
  controllers: [JiraController, JiraTicketsController, JiraWebhookController],
  providers: [JiraService, JiraPollerService, JiraDedupService],
  exports: [JiraService],
})
export class JiraModule {}
