import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoverageController } from './coverage.controller';
import { CoverageService } from './coverage.service';
import { JiraTicket } from '../../pipeline/jira/entities/jira-ticket.entity';
import { TestCase } from '../../pipeline/generator/entities/test-case.entity';
import { TicketCoverage } from './entities/ticket-coverage.entity';
import { ModuleCoverage } from './entities/module-coverage.entity';
import { LlmModule } from '../../platform/llm/llm.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      JiraTicket,
      TestCase,
      TicketCoverage,
      ModuleCoverage,
    ]),
    LlmModule,
  ],
  controllers: [CoverageController],
  providers: [CoverageService],
  exports: [CoverageService],
})
export class CoverageModule {}
