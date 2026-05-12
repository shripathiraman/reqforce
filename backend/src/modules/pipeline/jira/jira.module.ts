import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { JiraController } from './jira.controller';
import { JiraTicketsController } from './jira-tickets.controller';
import { JiraWebhookController } from './jira-webhook.controller';
import { JiraSyncController } from './jira-sync.controller';
import { JiraService } from './jira.service';
import { JiraSyncService } from './jira-sync.service';
import { JiraPollerService } from './jira-poller.service';
import { JiraDedupService } from './jira-dedup.service';
import { JiraProject } from './entities/jira-project.entity';
import { JiraTicket } from './entities/jira-ticket.entity';
import { JiraWebhook } from './entities/jira-webhook.entity';
import { ProjectMember } from './entities/project-member.entity';
import { UsersModule } from '../../identity/users/users.module';
import { AuditModule } from '../../../infrastructure/audit/audit.module';
import { GeneratorModule } from '../generator/generator.module';
import { RequirementScoringModule } from '../requirement-scoring/requirement-scoring.module';
import { ParserModule } from '../parser/parser.module';
import { RequirementWorkflowModule } from '../requirement-workflow/requirement-workflow.module';
@Module({
  imports: [
    TypeOrmModule.forFeature([JiraProject, JiraTicket, JiraWebhook, ProjectMember]),
    ScheduleModule.forRoot(),
    UsersModule,
    AuditModule,
    forwardRef(() => GeneratorModule),
    forwardRef(() => RequirementScoringModule),
    forwardRef(() => ParserModule),
    forwardRef(() => RequirementWorkflowModule),
  ],
  controllers: [JiraController, JiraTicketsController, JiraWebhookController, JiraSyncController],
  providers: [JiraService, JiraSyncService, JiraPollerService, JiraDedupService],
  exports: [JiraService, JiraSyncService],
})
export class JiraModule {}
