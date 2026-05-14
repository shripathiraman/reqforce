import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { AuditService } from '../../../infrastructure/audit/audit.service';
import { AuditActionType, AuditEntityType } from '../../../infrastructure/audit/entities/audit-log.entity';

interface LoginAuditContext {
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Auth Service
 *
 * Handles authentication flows (per backend.md Section 3.1, 8.1):
 * - Registration (public)
 * - Login with JWT access + refresh tokens
 * - Token refresh with rotation
 * - Logout (invalidate refresh token)
 *
 * Security:
 * - Access token: JWT HS256, 15-minute expiry
 * - Refresh token: JWT HS256, 7-day expiry, one active per user
 * - Token rotation: new refresh token on each refresh call
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Register a new user.
   */
  async register(dto: RegisterDto) {
    const { user } = await this.usersService.create({
      email: dto.email,
      password: dto.password,
      name: dto.name,
      role: UserRole.QA_TESTER, // Default role for self-registration
    });

    const tokens = await this.generateTokens(user);
    await this.usersService.updateRefreshToken(user.id, tokens.refreshToken);

    this.logger.log(`User registered: ${user.email}`);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * Login with email and password.
   */
  async login(dto: LoginDto, auditContext?: LoginAuditContext) {
    const user = await this.usersService.findByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(
        user.status === UserStatus.PENDING
          ? 'Account is pending approval'
          : user.status === UserStatus.SUSPENDED
            ? 'Account has been suspended'
            : 'Account is deactivated',
      );
    }

    const isPasswordValid = await this.usersService.validatePassword(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      await this.logLoginAudit(user, 'failed', auditContext, 'Invalid email or password');
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.generateTokens(user);
    await this.usersService.updateRefreshToken(user.id, tokens.refreshToken);

    await this.logLoginAudit(user, 'success', auditContext);

    this.logger.log(`User logged in: ${user.email}`);

    // If the user must change their password, signal the client without issuing
    // full session tokens — they must complete the change-password flow first.
    if (user.mustChangePassword) {
      const changePasswordToken = await this.generateChangePasswordToken(user);
      return {
        mustChangePassword: true,
        changePasswordToken,
        userId: user.id,
        email: user.email,
      };
    }

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * Change password for a user who must reset on first login.
   * Validates the scoped change-password JWT, validates current password,
   * sets new password, clears the flag, then issues normal session tokens.
   */
  async changePassword(changePasswordToken: string, currentPassword: string, newPassword: string) {
    let userId: string;
    try {
      const payload = await this.jwtService.verifyAsync(changePasswordToken, {
        secret: this.configService.get<string>('jwt.secret'),
      });
      if (payload.purpose !== 'change-password') {
        throw new Error('Wrong token purpose');
      }
      userId = payload.sub;
    } catch {
      throw new UnauthorizedException('Invalid or expired change-password token');
    }

    const user = await this.usersService.findByIdWithPassword(userId);

    if (!user) {
      throw new UnauthorizedException('Invalid request');
    }

    const isValid = await this.usersService.validatePassword(
      currentPassword,
      user.passwordHash,
    );

    if (!isValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException('New password must be different from the current password');
    }

    await this.usersService.updatePassword(userId, newPassword);

    const updatedUser = await this.usersService.findById(userId);
    const tokens = await this.generateTokens(updatedUser);
    await this.usersService.updateRefreshToken(userId, tokens.refreshToken);

    this.logger.log(`Password changed for user: ${userId}`);

    return {
      ...tokens,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        role: updatedUser.role,
      },
    };
  }

  /**
   * Refresh access token using a valid refresh token.
   * Implements token rotation: old refresh token is invalidated,
   * new one is issued.
   */
  async refreshTokens(dto: RefreshTokenDto) {
    try {
      const payload = await this.jwtService.verifyAsync(dto.refreshToken, {
        secret: this.configService.get<string>('jwt.secret'),
      });

      const user = await this.usersService.findByEmail(payload.email);

      if (!user || user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Verify the refresh token matches the stored one
      if (user.refreshToken !== dto.refreshToken) {
        // Possible token reuse detected — invalidate all tokens
        await this.usersService.updateRefreshToken(user.id, null);
        this.logger.warn(`Refresh token reuse detected for user ${user.id}`);
        throw new UnauthorizedException('Refresh token has been revoked');
      }

      // Rotate: generate new tokens, invalidate old refresh token
      const tokens = await this.generateTokens(user);
      await this.usersService.updateRefreshToken(user.id, tokens.refreshToken);

      return {
        ...tokens,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  /**
   * Forgot password — request a password reset.
   * Always returns success to prevent email enumeration.
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.usersService.findByEmail(dto.email);

    if (user) {
      // TODO: Send password reset email via email service
      this.logger.log(`Password reset requested for: ${dto.email}`);
    } else {
      this.logger.log(`Password reset requested for non-existent email: ${dto.email}`);
    }

    return {
      message: 'If an account with that email exists, a password reset link has been sent.',
    };
  }

  /**
   * Logout — invalidate the user's refresh token.
   */
  async logout(userId: string): Promise<void> {
    await this.usersService.updateRefreshToken(userId, null);
    this.logger.log(`User logged out: ${userId}`);
  }

  /**
   * Get the current user's profile from JWT payload.
   */
  async getProfile(userId: string) {
    return this.usersService.findById(userId);
  }

  // ─── Private Helpers ───────────────────────────────────────

  private async generateChangePasswordToken(user: User): Promise<string> {
    return this.jwtService.signAsync(
      { sub: user.id, purpose: 'change-password' },
      { expiresIn: 600 }, // 10 minutes
    );
  }

  /**
   * Generate JWT access and refresh tokens.
   */
  private async generateTokens(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      // Multi-tenancy: embed tenant context so TenantMiddleware can read it without a DB lookup
      tenantId: user.tenantId ?? '00000000-0000-0000-0000-000000000001',
    };

    const accessExpiry = this.configService.get<number>('jwt.accessExpiry', 900);
    const refreshExpiry = this.configService.get<number>('jwt.refreshExpiry', 604800);

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        expiresIn: accessExpiry,
      }),
      this.jwtService.signAsync(payload, {
        expiresIn: refreshExpiry,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      expiresIn: accessExpiry,
    };
  }

  private async logLoginAudit(
    user: User,
    outcome: 'success' | 'failed',
    auditContext?: LoginAuditContext,
    reason?: string,
  ): Promise<void> {
    try {
      await this.auditService.log({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        actionType: AuditActionType.LOGIN,
        entityType: AuditEntityType.USER,
        entityId: user.id,
        afterSnapshot: {
          email: user.email,
          outcome,
          ...(reason ? { reason } : {}),
        },
        ipAddress: auditContext?.ipAddress,
        userAgent: auditContext?.userAgent,
      });
    } catch (error: any) {
      // Authentication must not fail if audit persistence is unavailable.
      this.logger.error(`Login audit log failed for user ${user.id}: ${error.message}`);
    }
  }
}
