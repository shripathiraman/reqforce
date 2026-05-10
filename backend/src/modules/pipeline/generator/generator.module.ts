import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GeneratorController } from './generator.controller';
import { GeneratorService } from './generator.service';
import { GeneratorWorkerProcessor } from './generator-worker.processor';
import { TestCase } from './entities/test-case.entity';
import { TestStep } from './entities/test-step.entity';
import { GenerationJob } from './entities/generation-job.entity';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { LlmModule } from '../../platform/llm/llm.module';
import { JiraModule } from '../jira/jira.module';
import { AuditModule } from '../../../infrastructure/audit/audit.module';
import { ParserModule } from '../parser/parser.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TestCase, TestStep, GenerationJob, JiraTicket]),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('redis.host', 'localhost'),
          port: configService.get<number>('redis.port', 6379),
          password: configService.get<string>('redis.password', ''),
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue({
      name: 'generation',
      defaultJobOptions: {
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 },
      },
    }),
    LlmModule,
    forwardRef(() => JiraModule),
    AuditModule,
    forwardRef(() => ParserModule),
  ],
  controllers: [GeneratorController],
  providers: [GeneratorService, GeneratorWorkerProcessor],
  exports: [GeneratorService],
})
export class GeneratorModule {}
