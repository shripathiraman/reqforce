import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import {
  LoginResponseDto,
  RegisterResponseDto,
  RefreshResponseDto,
  LogoutResponseDto,
  UserProfileResponseDto,
  ForgotPasswordResponseDto,
} from './dto/auth-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { Public } from '../../../common/decorators/public.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Request } from 'express';

/**
 * Auth Controller
 *
 * Authentication endpoints (per backend.md Section 3.1).
 *
 * Public endpoints: register, login, refresh
 * Protected endpoints: logout, me
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /api/v1/auth/register — Register new user
   */
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new user', description: 'Self-registration endpoint. Creates a new user account with qa_tester role (default). Returns JWT access and refresh tokens immediately. The user status is set to active.' })
  @ApiBody({ type: RegisterDto })
  @ApiResponse({ status: 201, description: 'User registered successfully, returns JWT tokens', type: RegisterResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error (invalid email, weak password, etc.)' })
  @ApiResponse({ status: 409, description: 'Email already exists' })
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  /**
   * POST /api/v1/auth/login — Login with email/password
   */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login and receive JWT access + refresh tokens', description: 'Authenticates a user with email and password. Returns a short-lived access token (15 min) and a long-lived refresh token. Only active users can login.' })
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, description: 'Login successful, returns tokens and user info', type: LoginResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid credentials or account not active' })
  async login(@Body() loginDto: LoginDto, @Req() request: Request) {
    return this.authService.login(loginDto, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  /**
   * POST /api/v1/auth/refresh — Refresh access token
   */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh token', description: 'Exchanges a valid refresh token for a new access + refresh token pair. The old refresh token is invalidated (token rotation). Use this before the access token expires to maintain the session.' })
  @ApiBody({ type: RefreshTokenDto })
  @ApiResponse({ status: 200, description: 'New access and refresh tokens issued', type: RefreshResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  async refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refreshTokens(refreshTokenDto);
  }

  /**
   * POST /api/v1/auth/forgot-password — Request password reset
   */
  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset email', description: 'Sends a password reset link to the provided email address if an account exists. Always returns success to prevent email enumeration.' })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({ status: 200, description: 'Password reset instructions sent (if account exists)', type: ForgotPasswordResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error (invalid email format)' })
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  /**
   * POST /api/v1/auth/logout — Invalidate refresh token
   */
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Logout and invalidate refresh token', description: 'Invalidates the user\'s stored refresh token, effectively ending the session. The access token remains valid until it expires naturally.' })
  @ApiResponse({ status: 200, description: 'Logged out successfully', type: LogoutResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async logout(@CurrentUser('sub') userId: string) {
    await this.authService.logout(userId);
    return { message: 'Logged out successfully' };
  }

  /**
   * GET /api/v1/auth/me — Get current user profile
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get current user profile', description: 'Returns the authenticated user\'s profile information including role, status, and whether a Jira API token is configured.' })
  @ApiResponse({ status: 200, description: 'Current user profile', type: UserProfileResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getProfile(@CurrentUser('sub') userId: string) {
    return this.authService.getProfile(userId);
  }

  /**
   * POST /api/v1/auth/change-password — Complete forced password change
   */
  @Public()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change password (forced reset flow)', description: 'Used after login when mustChangePassword is true. Validates the current (temp) password, sets a new one, clears the flag, and returns session tokens.' })
  @ApiBody({ type: ChangePasswordDto })
  @ApiResponse({ status: 200, description: 'Password changed, returns session tokens' })
  @ApiResponse({ status: 400, description: 'Current password incorrect or new password same as current' })
  async changePassword(@Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(dto.changePasswordToken, dto.currentPassword, dto.newPassword);
  }
}
