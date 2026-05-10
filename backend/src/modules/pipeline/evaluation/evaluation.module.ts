import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { TestCase } from '../generator/entities/test-case.entity';
import { TestStep } from '../generator/entities/test-step.entity';
import { EvaluationController } from './evaluation.controller';
import { EvaluationGateway } from './evaluation.gateway';
import { EvaluationService } from './evaluation.service';
import { EvaluationWorkerProcessor } from './evaluation-worker.processor';
import { EvaluationSidecarClient } from './evaluation-sidecar.client';
import { EvaluationRun } from './entities/evaluation-run.entity';
import { EvaluationResultEntity } from './entities/evaluation-result.entity';
import { LlmModule } from '../../platform/llm/llm.module';
import { TestCasesModule } from '../../workspace/test-cases/test-cases.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([EvaluationRun, EvaluationResultEntity, TestCase, TestStep, JiraTicket]),
    LlmModule,
    TestCasesModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('redis.host', 'localhost'),
          port: configService.get<number>('redis.port', 6379),
          password: configService.get<string>('redis.password', ''),
        },
      }),
    }),
    BullModule.registerQueue({
      name: 'evaluation',
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 },
      },
    }),
  ],
  controllers: [EvaluationController],
  providers: [
    EvaluationService,
    EvaluationWorkerProcessor,
    EvaluationGateway,
    EvaluationSidecarClient,
  ],
  exports: [EvaluationService],
})
export class EvaluationModule {}
