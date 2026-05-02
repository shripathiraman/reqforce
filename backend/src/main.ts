import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { Logger } from 'nestjs-pino';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    // Suppress verbose module initialization logs (InstanceLoader)
    logger: ['error', 'warn'],
    bufferLogs: true,
  });

  // Use nestjs-pino as the global logger
  app.useLogger(app.get(Logger));

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  const corsOrigin = configService.get<string>('CORS_ORIGIN', 'http://localhost:3000');
  const metricsEnabled = configService.get<string>('METRICS_ENABLED', 'false') === 'true';

  // Security
  app.use(helmet());

  // CORS
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Global prefix
  app.setGlobalPrefix('api/v1', {
    exclude: ['metrics'],
  });

  // Global pipes — validate all incoming DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global filters
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Global interceptors
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Swagger API documentation
  const swaggerBuilder = new DocumentBuilder()
    .setTitle('ReqForge API')
    .setDescription(
      `## Overview\n\n` +
      `Enterprise-grade REST API for the AI-powered Test Case Generator platform. ` +
      `This API enables automated test case generation from Jira user stories using LLM providers (OpenAI, Groq), ` +
      `with full lifecycle management including review, approval, export, and audit logging.\n\n` +
      `## Authentication\n\n` +
      `All protected endpoints require a **Bearer JWT token** in the \`Authorization\` header. ` +
      `Obtain tokens via \`POST /api/v1/auth/login\` or \`POST /api/v1/auth/register\`. ` +
      `Access tokens are short-lived (15 min); use \`POST /api/v1/auth/refresh\` to rotate.\n\n` +
      `## Authorization Roles\n\n` +
      `| Role | Permissions |\n` +
      `|------|------------|\n` +
      `| **admin** | Full system access, user management, settings, audit logs |\n` +
      `| **qa_lead** | Approve/reject test cases, manage generation, bulk actions |\n` +
      `| **qa_tester** | Generate test cases, use chatbot, export |\n` +
      `| **viewer** | Read-only access to test cases and dashboard |\n\n` +
      `## Rate Limiting\n\n` +
      `API calls are subject to rate limiting. LLM-intensive operations (generation, chatbot) ` +
      `are governed by configurable budget thresholds.\n\n` +
      `## Error Format\n\n` +
      `All error responses follow the format: \`{ "statusCode": 4xx, "message": "...", "error": "..." }\``
    )
    .setVersion('1.0.0')
    .setContact('ReqForge Team', '', 'support@reqforge.dev')
    .setLicense('Proprietary', '')
    .addServer(`http://localhost:${port}`, 'Local Development')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter the JWT access token obtained from POST /api/v1/auth/login',
      },
      'bearer',
    )
    .addTag('auth', 'Authentication & authorization — register, login, token refresh, logout')
    .addTag('users', 'User management — CRUD, role assignment, status lifecycle, Jira token storage')
    .addTag('profile', 'User profile — self-service profile management, password change, personal API keys')
    .addTag('jira', 'Jira integration — project management, webhook CRUD & receiver')
    .addTag('jira-sync', 'Jira synchronization — manual sync triggers, project metadata, prompt previews')
    .addTag('parser', 'Requirement parsing — converting raw Jira tickets into structured requirements')
    .addTag('requirement-scoring', 'Requirement scoring — quality evaluation, batch scoring, simulation')
    .addTag('project-scoring-config', 'Project scoring configuration — per-project rules, versioning, rollback')
    .addTag('scoring-templates', 'Scoring templates — built-in and custom reusable scoring rule sets')
    .addTag('generation', 'Test case generation — queue jobs, monitor progress, cancel/retry')
    .addTag('evaluation', 'Evaluation — queue test case quality checks and inspect scored runs')
    .addTag('test-cases', 'Test case management — list, review, approve/reject, bulk actions, inline edit')
    .addTag('coverage', 'Coverage analysis — module-level stats, gap analysis, missing scenario detection')
    .addTag('exports', 'Export management — generate CSV/Excel/PDF exports of test cases')
    .addTag('notifications', 'Notifications — in-app notifications with WebSocket push support')
    .addTag('chatbot', 'AI Chatbot — conversational sessions with MCP tool-calling support')
    .addTag('dashboard', 'Dashboard & analytics — aggregated metrics for test cases, generation, tickets, budget')
    .addTag('audit', 'Audit logs — immutable trail of all user actions with before/after snapshots')
    .addTag('token-usage', 'Token usage & cost — detailed LLM consumption logs and cost trends')
    .addTag('settings', 'Admin settings — global LLM provider configuration and budget limits')
    .addTag('health', 'Health checks — system liveness, readiness, and dependency status')
  if (metricsEnabled) {
    swaggerBuilder.addTag('metrics', 'System metrics — Prometheus-formatted performance and usage metrics');
  }

  const swaggerConfig = swaggerBuilder.build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  if (!metricsEnabled) {
    for (const path of Object.keys(document.paths)) {
      if (path === '/metrics' || path.startsWith('/metrics/')) {
        delete document.paths[path];
      }
    }

    if (document.tags) {
      document.tags = document.tags.filter((tag) => tag.name !== 'metrics');
    }
  }

  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'none',
      filter: true,
      tagsSorter: 'alpha',
      operationsSorter: 'method',
    },
    customSiteTitle: 'ReqForge API Documentation',
  });

  await app.listen(port);
  
  const logger = app.get(Logger);
  logger.log(`🚀 Application running on: http://localhost:${port}`, 'Bootstrap');
  logger.log(`📚 Swagger docs available at: http://localhost:${port}/api/docs`, 'Bootstrap');
}

bootstrap();
