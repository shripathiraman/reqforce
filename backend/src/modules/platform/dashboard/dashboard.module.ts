import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { TestCase } from '../../pipeline/generator/entities/test-case.entity';
import { GenerationJob } from '../../pipeline/generator/entities/generation-job.entity';
import { JiraTicket } from '../../pipeline/jira/entities/jira-ticket.entity';
import { ExportJob } from '../../workspace/export/entities/export-job.entity';
import { AuditLog } from '../../../infrastructure/audit/entities/audit-log.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { LlmModule } from '../llm/llm.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TestCase, GenerationJob, JiraTicket, ExportJob, AuditLog, Notification]),
    LlmModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
