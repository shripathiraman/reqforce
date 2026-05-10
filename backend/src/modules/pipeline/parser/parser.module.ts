import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ParserService } from './parser.service';
import { ParserController } from './parser.controller';
import { ParserWorkerProcessor } from './parser-worker.processor';
import { LlmModule } from '../../platform/llm/llm.module';
import { JiraModule } from '../jira/jira.module';
import { AuditModule } from '../../../infrastructure/audit/audit.module';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { NotificationsModule } from '../../platform/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([JiraTicket]),
    BullModule.registerQueue({
      name: 'requirement-parsing',
    }),
    LlmModule,
    forwardRef(() => JiraModule),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [ParserController],
  providers: [ParserService, ParserWorkerProcessor],
  exports: [ParserService],
})
export class ParserModule {}
