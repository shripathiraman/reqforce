import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { TestCase } from '../generator/entities/test-case.entity';
import { GenerationJob } from '../generator/entities/generation-job.entity';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { ExportJob } from '../export/entities/export-job.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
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
