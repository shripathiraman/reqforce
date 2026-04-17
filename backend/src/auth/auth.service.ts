import {
  Injectable,
  UnauthorizedException,
  ConflictException,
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
  ) {}

  /**
   * Register a new user.
   */
  async register(dto: RegisterDto) {
    const user = await this.usersService.create({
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
  async login(dto: LoginDto) {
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
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.generateTokens(user);
    await this.usersService.updateRefreshToken(user.id, tokens.refreshToken);

    this.logger.log(`User logged in: ${user.email}`);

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

  /**
   * Generate JWT access and refresh tokens.
   */
  private async generateTokens(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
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
}
