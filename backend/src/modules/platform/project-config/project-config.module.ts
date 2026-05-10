import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectScoringConfig } from './entities/project-scoring-config.entity';
import { ScoringConfigVersion } from './entities/scoring-config-version.entity';
import { JiraTicket } from '../../pipeline/jira/entities/jira-ticket.entity';
import { ProjectConfigService } from './project-config.service';
import { ProjectConfigController } from './project-config.controller';
import { ConfigVersioningService } from './config-versioning.service';
import { ConfigValidationService } from './config-validation.service';
import { ConfigTestingService } from './config-testing.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProjectScoringConfig, ScoringConfigVersion, JiraTicket]),
  ],
  controllers: [ProjectConfigController],
  providers: [
    ProjectConfigService,
    ConfigVersioningService,
    ConfigValidationService,
    ConfigTestingService,
  ],
  exports: [TypeOrmModule, ProjectConfigService],
})
export class ProjectConfigModule {}
