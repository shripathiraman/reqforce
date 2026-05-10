import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';

import { AuthModule } from '../src/auth/auth.module';
import { UsersModule } from '../src/users/users.module';
import { JiraModule } from '../src/jira/jira.module';
import { HitlModule } from '../src/hitl/hitl.module';
import { RequirementWorkflowModule } from '../src/requirement-workflow/requirement-workflow.module';
import { LangfuseModule } from '../src/langfuse/langfuse.module';
import { NotificationsModule } from '../src/notifications/notifications.module';
import { LlmModule } from '../src/llm/llm.module';
import { RequirementScoringModule } from '../src/requirement-scoring/requirement-scoring.module';
import { GeneratorModule } from '../src/generator/generator.module';
import { EvaluationModule } from '../src/evaluation/evaluation.module';
import { AuditModule } from '../src/audit/audit.module';
import { AppConfigModule } from '../src/config/config.module';
import { TenantsModule } from '../src/tenants/tenants.module';

import { User, UserStatus, UserRole } from '../src/users/entities/user.entity';
import { HitlReview, HitlStatus } from '../src/hitl/entities/hitl-review.entity';
import {
  RequirementWorkflowState,
  WorkflowStatus,
} from '../src/requirement-workflow/entities/workflow-state.entity';
import { JiraProject } from '../src/jira/entities/jira-project.entity';
import { JiraTicket } from '../src/jira/entities/jira-ticket.entity';

const DEFAULT_TENANT = '00000000-0000-0000-0000-000000000001';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function typeOrmFactory(configService: ConfigService) {
  const sslEnabled = configService.get<string>('DB_SSL', 'false') === 'true';
  return {
    type: 'postgres' as const,
    host: configService.get<string>('DB_HOST', 'localhost'),
    port: configService.get<number>('DB_PORT', 5432),
    database: configService.get<string>('DB_NAME', 'reqforge'),
    username: configService.get<string>('DB_USER', 'reqforge'),
    password: configService.get<string>('DB_PASSWORD', 'reqforge_pass'),
    autoLoadEntities: true,
    synchronize: false,
    ssl: sslEnabled ? { rejectUnauthorized: false } : false,
  };
}

// ─── Suite ───────────────────────────────────────────────────────────────────

describe('Requirement Workflow E2E', () => {
  let app: INestApplication;
  let userRepo: Repository<User>;
  let hitlRepo: Repository<HitlReview>;
  let workflowRepo: Repository<RequirementWorkflowState>;
  let jiraProjectRepo: Repository<JiraProject>;
  let jiraTicketRepo: Repository<JiraTicket>;

  let adminToken: string;
  let adminUserId: string;
  let testProjectId: string;
  let testTicketId: string;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'] }),
        TypeOrmModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: typeOrmFactory,
        }),
        ScheduleModule.forRoot(),
        EventEmitterModule.forRoot({ global: true }),
        AppConfigModule,
        AuditModule,
        AuthModule,
        UsersModule,
        JiraModule,
        LlmModule,
        NotificationsModule,
        RequirementScoringModule,
        GeneratorModule,
        EvaluationModule,
        LangfuseModule,
        HitlModule,
        TenantsModule,
        RequirementWorkflowModule,
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();

    userRepo = module.get(getRepositoryToken(User));
    hitlRepo = module.get(getRepositoryToken(HitlReview));
    workflowRepo = module.get(getRepositoryToken(RequirementWorkflowState));
    jiraProjectRepo = module.get(getRepositoryToken(JiraProject));
    jiraTicketRepo = module.get(getRepositoryToken(JiraTicket));

    // Seed admin user
    const nonce = Date.now();
    const email = `workflow-e2e-admin-${nonce}@example.com`;

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: 'StrongPass123!', name: 'Workflow E2E Admin' })
      .expect(201);

    adminUserId = regRes.body?.user?.id;
    await userRepo.update(adminUserId, {
      status: UserStatus.ACTIVE,
      role: UserRole.ADMIN,
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'StrongPass123!' })
      .expect(200);

    adminToken = loginRes.body?.accessToken;

    // Seed a Jira project and ticket directly via repo
    const project = jiraProjectRepo.create({
      tenantId: DEFAULT_TENANT,
      key: `WFE2E${nonce}`,
      name: 'Workflow E2E Project',
      jiraProjectId: `wfe2e-${nonce}`,
    } as any);
    const savedProject = await jiraProjectRepo.save(project);
    testProjectId = savedProject.id;

    const ticket = jiraTicketRepo.create({
      tenantId: DEFAULT_TENANT,
      projectId: testProjectId,
      jiraId: `WFE2E-${nonce}`,
      key: `WFE2E-${nonce}`,
      summary: 'E2E Test Ticket — User login flow',
      description: 'As a user I want to log in so that I can access the system',
      acceptanceCriteria: 'Given valid credentials, when I submit the form, then I see the dashboard',
      status: 'To Do',
      issueType: 'Story',
      priority: 'Medium',
    } as any);
    const savedTicket = await jiraTicketRepo.save(ticket);
    testTicketId = savedTicket.id;
  });

  afterAll(async () => {
    // Clean up created records
    if (testTicketId) await jiraTicketRepo.delete(testTicketId).catch(() => null);
    if (testProjectId) await jiraProjectRepo.delete(testProjectId).catch(() => null);
    if (adminUserId) await userRepo.delete(adminUserId).catch(() => null);
    if (app) await app.close();
  });

  // ─── 1. Start workflow ─────────────────────────────────────────────────────

  describe('POST /requirements/workflow/start', () => {
    it('returns 202 with a workflowStateId', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/requirements/workflow/start')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ jiraTicketId: testTicketId, projectId: testProjectId })
        .expect(202);

      expect(res.body).toHaveProperty('workflowStateId');
      expect(typeof res.body.workflowStateId).toBe('string');
    });

    it('rejects missing jiraTicketId', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/requirements/workflow/start')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ projectId: testProjectId })
        .expect(400);
    });

    it('requires authentication', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/requirements/workflow/start')
        .send({ jiraTicketId: testTicketId, projectId: testProjectId })
        .expect(401);
    });
  });

  // ─── 2. Poll workflow state ────────────────────────────────────────────────

  describe('GET /requirements/workflow/:id', () => {
    let workflowStateId: string;

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/requirements/workflow/start')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ jiraTicketId: testTicketId, projectId: testProjectId })
        .expect(202);
      workflowStateId = res.body.workflowStateId;
    });

    it('returns the workflow record', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/requirements/workflow/${workflowStateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.id).toBe(workflowStateId);
      expect(res.body).toHaveProperty('status');
      expect(res.body).toHaveProperty('currentNode');
    });

    it('returns 404 for unknown id', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/requirements/workflow/00000000-0000-0000-0000-000000000099')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });

  // ─── 3. List workflows ─────────────────────────────────────────────────────

  describe('GET /requirements/workflow', () => {
    it('returns an array of workflow states', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/requirements/workflow')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  // ─── 4. HITL task listing ──────────────────────────────────────────────────

  describe('GET /hitl/tasks', () => {
    it('returns an array (may be empty)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/hitl/tasks')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /hitl/tasks/all', () => {
    it('returns all tasks for the tenant', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/hitl/tasks/all')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /hitl/stats', () => {
    it('returns workload stats', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/hitl/stats')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('pending');
      expect(res.body).toHaveProperty('resolved');
      expect(res.body).toHaveProperty('expired');
      expect(res.body).toHaveProperty('avgResolutionHours');
    });
  });

  // ─── 5. HITL decide — seeded review ───────────────────────────────────────

  describe('POST /requirements/hitl/:id/decide', () => {
    let reviewId: string;
    let workflowStateId: string;

    beforeAll(async () => {
      // Create a workflow state record directly
      const wf = workflowRepo.create({
        id: '00000000-e2e0-0000-0000-000000000001',
        tenantId: DEFAULT_TENANT,
        jiraTicketId: testTicketId,
        currentNode: 'hitl_review' as any,
        previousNodes: ['extract', 'parse', 'score'],
        status: WorkflowStatus.WAITING_HITL,
        workflowState: { userId: adminUserId },
        retryCount: 0,
      });
      await workflowRepo.save(wf);
      workflowStateId = wf.id;

      // Create the HITL review record
      const review = hitlRepo.create({
        tenantId: DEFAULT_TENANT,
        workflowStateId,
        jiraTicketId: testTicketId,
        initialScore: 65,
        requirementSnapshot: { title: 'E2E Test Ticket', description: 'E2E test' },
        assignedTo: adminUserId,
        status: HitlStatus.PENDING,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      const saved = await hitlRepo.save(review);
      reviewId = saved.id;
    });

    afterAll(async () => {
      if (reviewId) await hitlRepo.delete(reviewId).catch(() => null);
      if (workflowStateId) await workflowRepo.delete(workflowStateId).catch(() => null);
    });

    it('rejects missing decision field', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/requirements/hitl/${reviewId}/decide`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'no decision given' })
        .expect(400);
    });

    it('accepts approved decision and resumes workflow', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/requirements/hitl/${reviewId}/decide`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'approved', reason: 'Looks good' })
        .expect(200);

      // Verify the HITL review is now resolved
      const updated = await hitlRepo.findOne({ where: { id: reviewId } });
      expect(updated?.status).toBe(HitlStatus.RESOLVED);
      expect(updated?.decision).toBe('approved');
    });

    it('returns 404 for unknown review id', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/requirements/hitl/00000000-0000-0000-0000-999999999999/decide')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'approved' })
        .expect(404);
    });
  });
});
