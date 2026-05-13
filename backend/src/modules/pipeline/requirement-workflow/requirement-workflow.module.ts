import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequirementWorkflowState } from './entities/workflow-state.entity';
import { HitlReview } from '../../workspace/hitl/entities/hitl-review.entity';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { TestCase } from '../generator/entities/test-case.entity';

import { RequirementWorkflowService } from './requirement-workflow.service';
import { RequirementWorkflowController } from './requirement-workflow.controller';

import { ExtractNode } from './nodes/extract.node';
import { ParseNode } from './nodes/parse.node';
import { ScoreNode } from './nodes/score.node';
import { HitlNode } from './nodes/hitl.node';
import { GenerateNode } from './nodes/generate.node';
import { EvaluateNode } from './nodes/evaluate.node';
import { ExportNode } from './nodes/export.node';

import { LlmModule } from '../../platform/llm/llm.module';
import { NotificationsModule } from '../../platform/notifications/notifications.module';
import { UsersModule } from '../../identity/users/users.module';
import { RequirementScoringModule } from '../requirement-scoring/requirement-scoring.module';
import { GeneratorModule } from '../generator/generator.module';
import { EvaluationModule } from '../evaluation/evaluation.module';
import { ParserModule } from '../parser/parser.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RequirementWorkflowState,
      HitlReview,
      JiraTicket,
      TestCase,
    ]),
    LlmModule,
    NotificationsModule,
    UsersModule,
    RequirementScoringModule,
    GeneratorModule,
    EvaluationModule,
    ParserModule,
  ],
  providers: [
    RequirementWorkflowService,
    ExtractNode,
    ParseNode,
    ScoreNode,
    HitlNode,
    GenerateNode,
    EvaluateNode,
    ExportNode,
  ],
  controllers: [RequirementWorkflowController],
  exports: [RequirementWorkflowService],
})
export class RequirementWorkflowModule {}
