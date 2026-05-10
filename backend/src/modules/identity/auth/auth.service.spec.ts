import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { AuditActionType, AuditEntityType } from '../../../infrastructure/audit/entities/audit-log.entity';

describe('AuthService login audit logging', () => {
  const usersService = {
    create: jest.fn(),
    findByEmail: jest.fn(),
    validatePassword: jest.fn(),
    updateRefreshToken: jest.fn(),
    findById: jest.fn(),
  };

  const jwtService = {
    signAsync: jest.fn(),
    verifyAsync: jest.fn(),
  };

  const configService = {
    get: jest.fn((key: string, defaultValue?: number | string) => {
      if (key === 'jwt.accessExpiry') return 900;
      if (key === 'jwt.refreshExpiry') return 604800;
      return defaultValue;
    }),
  };

  const auditService = {
    log: jest.fn(),
  };

  const user: User = {
    id: '9f827f5e-73cc-4af6-9e29-ee6ad44a0a1b',
    email: 'user@company.com',
    passwordHash: '$2b$12$abc',
    name: 'QA User',
    role: UserRole.QA_TESTER,
    jiraApiTokenEncrypted: null,
    status: UserStatus.ACTIVE,
    refreshToken: null,
    primaryLlmApiKeyEncrypted: null,
    fallbackLlmApiKeyEncrypted: null,
    mustChangePassword: false,
    tenantId: '00000000-0000-0000-0000-000000000001',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      usersService as any,
      jwtService as any,
      configService as any,
      auditService as any,
    );
  });

  it('logs successful login to audit logs', async () => {
    usersService.findByEmail.mockResolvedValue(user);
    usersService.validatePassword.mockResolvedValue(true);
    usersService.updateRefreshToken.mockResolvedValue(undefined);
    jwtService.signAsync
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
    auditService.log.mockResolvedValue({ id: 'audit-1' });

    const result = await service.login(
      { email: user.email, password: 'correct-password' },
      { ipAddress: '127.0.0.1', userAgent: 'jest-agent' },
    );

    if ('user' in result) {
      expect(result.user.id).toBe(user.id);
    } else {
      throw new Error('Expected login to return user details, but got password change requirement');
    }
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: user.id,
        userRole: user.role,
        actionType: AuditActionType.LOGIN,
        entityType: AuditEntityType.USER,
        entityId: user.id,
        ipAddress: '127.0.0.1',
        userAgent: 'jest-agent',
        afterSnapshot: expect.objectContaining({
          email: user.email,
          outcome: 'success',
        }),
      }),
    );
  });

  it('logs failed password attempts for existing users', async () => {
    usersService.findByEmail.mockResolvedValue(user);
    usersService.validatePassword.mockResolvedValue(false);
    auditService.log.mockResolvedValue({ id: 'audit-2' });

    await expect(
      service.login(
        { email: user.email, password: 'wrong-password' },
        { ipAddress: '10.0.0.4', userAgent: 'jest-agent' },
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(usersService.updateRefreshToken).not.toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: user.id,
        actionType: AuditActionType.LOGIN,
        afterSnapshot: expect.objectContaining({
          outcome: 'failed',
          reason: 'Invalid email or password',
        }),
      }),
    );
  });

  it('does not attempt audit write when user is not found', async () => {
    usersService.findByEmail.mockResolvedValue(null);

    await expect(
      service.login({ email: 'missing@company.com', password: 'any' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(auditService.log).not.toHaveBeenCalled();
  });
});
