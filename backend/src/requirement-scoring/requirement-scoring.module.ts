import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequirementScoringService } from './requirement-scoring.service';
import { RequirementScoringController } from './requirement-scoring.controller';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { LlmModule } from '../llm/llm.module';
import { GeneratorModule } from '../generator/generator.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([JiraTicket]),
    LlmModule,
    forwardRef(() => GeneratorModule),
  ],
  controllers: [RequirementScoringController],
  providers: [RequirementScoringService],
  exports: [RequirementScoringService],
})
export class RequirementScoringModule {}
