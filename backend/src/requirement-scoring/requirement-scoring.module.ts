import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequirementScoringService } from './requirement-scoring.service';
import { RequirementScoringController } from './requirement-scoring.controller';
import { ScoringCacheService } from './scoring-cache.service';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { LlmModule } from '../llm/llm.module';
import { GeneratorModule } from '../generator/generator.module';
import { TemplatesModule } from '../templates/templates.module';
import { ProjectConfigModule } from '../project-config/project-config.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([JiraTicket]),
    LlmModule,
    forwardRef(() => GeneratorModule),
    TemplatesModule,
    ProjectConfigModule,
  ],
  controllers: [RequirementScoringController],
  providers: [RequirementScoringService, ScoringCacheService],
  exports: [RequirementScoringService, ScoringCacheService],
})
export class RequirementScoringModule {}
