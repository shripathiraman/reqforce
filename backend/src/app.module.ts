import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigModule } from './config/config.module';
import { AuthModule } from './modules/identity/auth/auth.module';
import { UsersModule } from './modules/identity/users/users.module';
import { LlmModule } from './modules/platform/llm/llm.module';
import { JiraModule } from './modules/pipeline/jira/jira.module';
import { ParserModule } from './modules/pipeline/parser/parser.module';
import { GeneratorModule } from './modules/pipeline/generator/generator.module';
import { TestCasesModule } from './modules/workspace/test-cases/test-cases.module';
import { NotificationsModule } from './modules/platform/notifications/notifications.module';
import { AuditModule } from './infrastructure/audit/audit.module';
import { ExportModule } from './modules/workspace/export/export.module';
import { DashboardModule } from './modules/platform/dashboard/dashboard.module';
import { HealthModule } from './infrastructure/health/health.module';
import { ChatbotModule } from './modules/assistant/chatbot/chatbot.module';
import { LoggerModule } from 'nestjs-pino';
import { SettingsModule } from './modules/platform/settings/settings.module';
import { TokenUsageModule } from './modules/platform/token-usage/token-usage.module';
import { MonitoringModule } from './infrastructure/metrics/monitoring.module';
import { AppConfig } from './config/entities/app-config.entity';
import { EvaluationModule } from './modules/pipeline/evaluation/evaluation.module';
import { ProfileModule } from './modules/identity/profile/profile.module';
import { CoverageModule } from './modules/workspace/coverage/coverage.module';
import { RequirementScoringModule } from './modules/pipeline/requirement-scoring/requirement-scoring.module';
import { TemplatesModule } from './modules/workspace/templates/templates.module';
import { ProjectConfigModule } from './modules/platform/project-config/project-config.module';
import { TenantsModule } from './modules/identity/tenants/tenants.module';
import { TenantMiddleware } from './modules/identity/tenants/tenant.middleware';
import { LangfuseModule } from './infrastructure/langfuse/langfuse.module';
import { RequirementWorkflowModule } from './modules/pipeline/requirement-workflow/requirement-workflow.module';
import { HitlModule } from './modules/workspace/hitl/hitl.module';

@Module({
  imports: [
    // Load environment variables globally
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),

    // Application configuration module
    AppConfigModule,

    // Cron scheduling (HITL expiry, etc.)
    ScheduleModule.forRoot(),

    // Event emitter for cross-module events (ticket.status.generated, etc.)
    EventEmitterModule.forRoot({ global: true }),

    // Pino Logger — Beautified terminal logs
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const isDev = configService.get<string>('NODE_ENV') === 'development';
        return {
          pinoHttp: {
            level: isDev ? 'debug' : 'info',
            transport: isDev
              ? {
                  target: 'pino-pretty',
                  options: {
                    colorize: true,
                    levelFirst: true,
                    translateTime: 'SYS:HH:MM:ss',
                    ignore: 'pid,hostname',
                    singleLine: true,
                  },
                }
              : undefined,
            // Custom auto logging is handled by LoggingInterceptor
            autoLogging: false,
            // Better serialization
            serializers: {
              req: (req) => ({
                id: req.id,
                method: req.method,
                url: req.url,
              }),
            },
          },
        };
      },
      inject: [ConfigService],
    }),

    // TypeORM — PostgreSQL connection
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const sslEnabled = configService.get<string>('DB_SSL', 'false') === 'true';
        return {
          type: 'postgres',
          host: configService.get<string>('database.host', 'localhost'),
          port: configService.get<number>('database.port', 5432),
          database: configService.get<string>('database.name', 'testgen'),
          username: configService.get<string>('database.user', 'testgen_app'),
          password: configService.get<string>('database.password', ''),
          entities: [AppConfig],
          autoLoadEntities: true,
          synchronize: configService.get<boolean>('database.synchronize'),
          logging: configService.get<boolean>('database.queryLogging') 
            ? true 
            : ['error', 'warn', 'schema'],
          poolSize: configService.get<number>('database.maxConnections'),
          ssl: sslEnabled ? { rejectUnauthorized: false } : false,
        };
      },
    }),

    // Feature modules
    AuthModule,
    UsersModule,
    LlmModule,
    JiraModule,
    ParserModule,
    GeneratorModule,
    TestCasesModule,
    NotificationsModule,
    AuditModule,
    ExportModule,
    DashboardModule,
    HealthModule,
    ChatbotModule,
    SettingsModule,
    TokenUsageModule,
    MonitoringModule,
    EvaluationModule,
    ProfileModule,
    CoverageModule,
    RequirementScoringModule,
    TemplatesModule,
    ProjectConfigModule,
    TenantsModule,
    LangfuseModule,
    HitlModule,
    RequirementWorkflowModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(TenantMiddleware)
      .exclude(
        { path: 'api/v1/auth/login', method: RequestMethod.POST },
        { path: 'api/v1/auth/register', method: RequestMethod.POST },
        { path: 'api/v1/auth/refresh', method: RequestMethod.POST },
        { path: 'api/v1/health', method: RequestMethod.GET },
        { path: 'api/v1/health/(.*)', method: RequestMethod.GET },
      )
      .forRoutes('*');
  }
}
