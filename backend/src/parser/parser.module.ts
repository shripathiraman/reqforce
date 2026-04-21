import { Module, forwardRef } from '@nestjs/common';
import { ParserService } from './parser.service';
import { ParserController } from './parser.controller';
import { LlmModule } from '../llm/llm.module';
import { JiraModule } from '../jira/jira.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [LlmModule, forwardRef(() => JiraModule), AuditModule],
  controllers: [ParserController],
  providers: [ParserService],
  exports: [ParserService],
})
export class ParserModule {}
