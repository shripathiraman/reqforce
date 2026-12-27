import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { RequirementScoringService } from './requirement-scoring.service';
import { RequirementScoringController } from './requirement-scoring.controller';
import { ScoringWorkerProcessor } from './requirement-scoring-worker.processor';
import { ScoringCacheService } from './scoring-cache.service';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { LlmModule } from '../../platform/llm/llm.module';
import { GeneratorModule } from '../generator/generator.module';
import { TemplatesModule } from '../../workspace/templates/templates.module';
import { ProjectConfigModule } from '../../platform/project-config/project-config.module';
import { NotificationsModule } from '../../platform/notifications/notifications.module';
import { LangfuseModule } from '../../../infrastructure/langfuse/langfuse.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([JiraTicket]),
    BullModule.registerQueue({
      name: 'requirement-scoring',
    }),
    LlmModule,
    forwardRef(() => GeneratorModule),
    TemplatesModule,
    ProjectConfigModule,
    NotificationsModule,
    LangfuseModule,
  ],
  controllers: [RequirementScoringController],
  providers: [RequirementScoringService, ScoringCacheService, ScoringWorkerProcessor],
  exports: [RequirementScoringService, ScoringCacheService],
})
export class RequirementScoringModule {}
