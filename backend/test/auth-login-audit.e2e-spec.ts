import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';

import { AuthModule } from '../src/auth/auth.module';
import { UsersModule } from '../src/users/users.module';
import { AuditModule } from '../src/audit/audit.module';
import { User, UserStatus } from '../src/users/entities/user.entity';
import { AuditLog, AuditActionType } from '../src/audit/entities/audit-log.entity';

describe('Auth Login Audit (e2e)', () => {
  let app: INestApplication;
  let userRepository: Repository<User>;
  let auditLogRepository: Repository<AuditLog>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: ['.env'],
        }),
        TypeOrmModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (configService: ConfigService) => {
            const sslEnabled = configService.get<string>('DB_SSL', 'false') === 'true';
            return {
              type: 'postgres' as const,
              host: configService.get<string>('DB_HOST', 'localhost'),
              port: configService.get<number>('DB_PORT', 5432),
              database: configService.get<string>('DB_NAME', 'testgen'),
              username: configService.get<string>('DB_USER', 'testgen_app'),
              password: configService.get<string>('DB_PASSWORD', ''),
              autoLoadEntities: true,
              synchronize: false,
              ssl: sslEnabled ? { rejectUnauthorized: false } : false,
            };
          },
        }),
        UsersModule,
        AuditModule,
        AuthModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );

    await app.init();

    userRepository = moduleFixture.get<Repository<User>>(getRepositoryToken(User));
    auditLogRepository = moduleFixture.get<Repository<AuditLog>>(getRepositoryToken(AuditLog));
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('writes a login audit log entry on successful login', async () => {
    const nonce = Date.now();
    const email = `audit-login-${nonce}@example.com`;
    const password = 'StrongPass123!';

    const registerResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('User-Agent', 'jest-e2e-register')
      .send({
        email,
        password,
        name: 'Audit Login E2E',
      })
      .expect(201);

    const userId: string = registerResponse.body?.user?.id;

    await userRepository.update(userId, { status: UserStatus.ACTIVE });

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('User-Agent', 'jest-e2e-login')
      .send({
        email,
        password,
      })
      .expect(200);

    const audit = await auditLogRepository.findOne({
      where: {
        userId,
        actionType: AuditActionType.LOGIN,
      },
      order: { createdAt: 'DESC' },
    });

    expect(audit).toBeDefined();
    expect(audit?.entityId).toBe(userId);
    expect(audit?.afterSnapshot).toEqual(
      expect.objectContaining({
        email,
        outcome: 'success',
      }),
    );
    expect(audit?.ipAddress).toBeTruthy();
    expect(audit?.userAgent).toContain('jest-e2e-login');
  });

  it('writes a failed login audit log entry for wrong password on existing user', async () => {
    const nonce = Date.now();
    const email = `audit-failed-${nonce}@example.com`;
    const password = 'StrongPass123!';

    const registerResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('User-Agent', 'jest-e2e-register-failed')
      .send({
        email,
        password,
        name: 'Audit Failed Login E2E',
      })
      .expect(201);

    const userId: string = registerResponse.body?.user?.id;

    await userRepository.update(userId, { status: UserStatus.ACTIVE });

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('User-Agent', 'jest-e2e-login-failed')
      .send({
        email,
        password: 'WrongPass123!',
      })
      .expect(401);

    const audit = await auditLogRepository.findOne({
      where: {
        userId,
        actionType: AuditActionType.LOGIN,
      },
      order: { createdAt: 'DESC' },
    });

    expect(audit).toBeDefined();
    expect(audit?.afterSnapshot).toEqual(
      expect.objectContaining({
        email,
        outcome: 'failed',
        reason: 'Invalid email or password',
      }),
    );
    expect(audit?.userAgent).toContain('jest-e2e-login-failed');
  });

  it('does not write login audit log when email does not exist', async () => {
    const nonce = Date.now();
    const unknownEmail = `audit-missing-${nonce}@example.com`;
    const markerUserAgent = `jest-e2e-unknown-email-${nonce}`;

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('User-Agent', markerUserAgent)
      .send({
        email: unknownEmail,
        password: 'AnyPass123!',
      })
      .expect(401);

    const audit = await auditLogRepository.findOne({
      where: {
        actionType: AuditActionType.LOGIN,
        userAgent: markerUserAgent,
      },
    });

    expect(audit).toBeNull();
  });
});
