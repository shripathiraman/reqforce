import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ProfileService } from './profile.service';
import {
  ChangePasswordDto,
  ProfileResponseDto,
  UpdateMyJiraTokenDto,
  UpdateMyLlmKeysDto,
} from './dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

/**
 * Profile Controller
 *
 * Self-service profile endpoints for authenticated users.
 * All endpoints are scoped to the current user (via JWT token).
 *
 * Routes:
 * - GET    /api/v1/profile/me              → Get current user's profile
 * - PATCH  /api/v1/profile/me/password     → Change password
 * - POST   /api/v1/profile/me/jira-token   → Save/update Jira token
 * - POST   /api/v1/profile/me/llm-keys     → Save/update personal LLM keys
 */
@ApiTags('profile')
@ApiBearerAuth('bearer')
@Controller('profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  /**
   * Get the current user's profile (read-only fields only).
   * Returns: id, email, name, role, status, createdAt, updatedAt, jira connection status
   * Does NOT return: password hash, encrypted jira token
   */
  @Get('me')
  @ApiOperation({
    summary: 'Get current user profile',
    description: 'Fetch the authenticated user\'s profile information (read-only). Returns public profile data only.',
  })
  @ApiResponse({
    status: 200,
    description: 'User profile retrieved successfully',
    type: ProfileResponseDto,
  })
  async getMyProfile(@CurrentUser('sub') userId: string): Promise<ProfileResponseDto> {
    return this.profileService.getMyProfile(userId);
  }

  /**
   * Change the current user's password.
   * Requires current password verification before allowing change.
   */
  @Patch('me/password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change password',
    description: 'Update the authenticated user\'s password. Requires verification of current password.',
  })
  @ApiResponse({
    status: 200,
    description: 'Password changed successfully',
    schema: {
      properties: {
        message: { type: 'string', example: 'Password updated successfully' },
      },
    },
  })
  async changePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    return this.profileService.changePassword(userId, dto);
  }

  @Post('me/jira-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Save or clear my Jira API token',
    description:
      'Stores the authenticated user Jira API token in encrypted form. Empty string clears token, omitted value keeps existing token.',
  })
  @ApiResponse({
    status: 200,
    description: 'Jira token updated successfully',
    schema: {
      properties: {
        message: { type: 'string', example: 'Jira token settings updated successfully' },
      },
    },
  })
  async updateMyJiraToken(
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateMyJiraTokenDto,
  ): Promise<{ message: string }> {
    return this.profileService.updateMyJiraToken(userId, dto);
  }

  @Post('me/llm-keys')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Save or clear my personal LLM API keys',
    description:
      'Stores user-specific encrypted LLM API keys for primary and fallback providers. Empty string clears a key; omitted value keeps current.',
  })
  @ApiResponse({
    status: 200,
    description: 'LLM keys updated successfully',
    schema: {
      properties: {
        message: { type: 'string', example: 'Personal LLM key settings updated successfully' },
      },
    },
  })
  async updateMyLlmKeys(
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateMyLlmKeysDto,
  ): Promise<{ message: string }> {
    return this.profileService.updateMyLlmKeys(userId, dto);
  }

}

