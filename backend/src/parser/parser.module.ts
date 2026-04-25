import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ParserService } from './parser.service';
import { ParserController } from './parser.controller';
import { LlmModule } from '../llm/llm.module';
import { JiraModule } from '../jira/jira.module';
import { AuditModule } from '../audit/audit.module';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([JiraTicket]),
    LlmModule,
    forwardRef(() => JiraModule),
    AuditModule,
  ],
  controllers: [ParserController],
  providers: [ParserService],
  exports: [ParserService],
})
export class ParserModule {}
