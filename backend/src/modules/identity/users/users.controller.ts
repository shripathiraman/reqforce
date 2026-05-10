import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiParam,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateJiraTokenDto } from './dto/update-jira-token.dto';
import { UserResponseDto, PaginatedUsersResponseDto, UserActionResponseDto } from './dto/user-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

/**
 * Users Controller
 *
 * REST endpoints for user management (per backend.md Section 3.2).
 * All endpoints require authentication and Admin role (except jira-token which allows Self).
 */
@ApiTags('users')
@ApiBearerAuth('bearer')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * GET /api/v1/users — List all users (paginated)
   */
  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'List all users (paginated)', description: 'Returns a paginated list of all users. Sensitive fields (passwordHash, refreshToken, jiraApiTokenEncrypted) are excluded. Admin-only.' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (1-based)', example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, description: 'Items per page', example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated list of users', type: PaginatedUsersResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async findAll(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.usersService.findAll(page, pageSize);
  }

  /**
   * GET /api/v1/users/export — Export all users as CSV
   */
  @Get('export')
  @Roles('admin')
  @ApiOperation({ summary: 'Export all users as CSV', description: 'Returns a CSV file containing all users with columns: Name, Email, Role, Status, Last Active, Created On. Admin-only.' })
  @ApiResponse({ status: 200, description: 'CSV file download' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async exportCsv(@Res() res: Response) {
    const csv = await this.usersService.exportCsv();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=users-${new Date().toISOString().slice(0, 10)}.csv`);
    res.send(csv);
  }

  /**
   * GET /api/v1/users/:id — Get user by ID
   */
  @Get(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Get user by ID', description: 'Returns user details excluding sensitive fields. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 200, description: 'User details', type: UserResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.findById(id);
  }

  /**
   * POST /api/v1/users — Create user (admin-created accounts)
   */
  @Post()
  @Roles('admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new user', description: 'Admin-created account. The user is created with active status by default. Password is hashed with bcrypt before storage.' })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: 'User created successfully', type: UserResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  @ApiResponse({ status: 409, description: 'Email already exists' })
  async create(@Body() createUserDto: CreateUserDto) {
    const { user, tempPassword } = await this.usersService.create(createUserDto);
    // Return without sensitive fields; include tempPassword only if auto-generated
    const { passwordHash, jiraApiTokenEncrypted, refreshToken, ...result } = user;
    return { ...result, ...(tempPassword ? { tempPassword } : {}) };
  }

  /**
   * PATCH /api/v1/users/:id — Update user (role, name, status)
   */
  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update user details', description: 'Update user name and/or role. Only provided fields are changed. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiBody({ type: UpdateUserDto })
  @ApiResponse({ status: 200, description: 'User updated successfully', type: UserResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.update(id, updateUserDto);
  }

  /**
   * DELETE /api/v1/users/:id — Soft-delete user
   */
  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a user', description: 'Sets user status to deleted. The record is preserved in the database for audit purposes. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 204, description: 'User soft-deleted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.usersService.softDelete(id);
  }

  /**
   * PATCH /api/v1/users/:id/activate — Admin approves a pending user
   */
  @Patch(':id/activate')
  @Roles('admin')
  @ApiOperation({ summary: 'Activate a pending user', description: 'Transitions user status from pending → active. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 200, description: 'User activated', type: UserResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition (user is not in pending state)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.activate(id);
  }

  /**
   * PATCH /api/v1/users/:id/deactivate — Deactivate an active user
   */
  @Patch(':id/deactivate')
  @Roles('admin')
  @ApiOperation({ summary: 'Deactivate an active user', description: 'Transitions user status from active → inactive. The user cannot login while inactive. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 200, description: 'User deactivated', type: UserResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition (user is not in active state)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.deactivate(id);
  }

  /**
   * PATCH /api/v1/users/:id/suspend — Suspend a user (security hold)
   */
  @Patch(':id/suspend')
  @Roles('admin')
  @ApiOperation({ summary: 'Suspend a user', description: 'Places user on security hold (active → suspended). Use for compromised accounts or policy violations. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 200, description: 'User suspended', type: UserResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async suspend(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.suspend(id);
  }

  /**
   * PATCH /api/v1/users/:id/reactivate — Reactivate an inactive or suspended user
   */
  @Patch(':id/reactivate')
  @Roles('admin')
  @ApiOperation({ summary: 'Reactivate an inactive or suspended user', description: 'Transitions user status from inactive/suspended → active. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 200, description: 'User reactivated', type: UserResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async reactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.reactivate(id);
  }

  /**
   * POST /api/v1/users/:id/reset-password — Admin resets a user's password
   */
  @Post(':id/reset-password')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin reset user password', description: 'Generates a new temporary password for the user, sets mustChangePassword = true. Returns the plain-text password once - admin must share it securely. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiResponse({ status: 200, description: 'Temporary password generated', schema: { properties: { tempPassword: { type: 'string' } } } })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async adminResetPassword(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.adminResetPassword(id);
  }

  /**
   * PATCH /api/v1/users/:id/jira-token — Store/update encrypted Jira API token
   * Allowed for the user themselves (Self) or Admin.
   */
  @Patch(':id/jira-token')
  @ApiOperation({ summary: 'Store or update Jira API token (encrypted)', description: 'Stores the user\'s Jira Cloud API token, encrypted with AES-256-GCM. Token is validated against the Jira API before storage. Allowed for the user themselves or admin.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'User UUID' })
  @ApiBody({ type: UpdateJiraTokenDto })
  @ApiResponse({ status: 200, description: 'Jira token updated', type: UserActionResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Not authorized (can only update own token or be admin)' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async updateJiraToken(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateJiraTokenDto,
    @CurrentUser() currentUser: any,
  ) {
    // Allow self-update or admin
    if (currentUser.sub !== id && currentUser.role !== 'admin') {
      throw new Error('You can only update your own Jira token');
    }

    await this.usersService.updateJiraToken(id, dto);
    return { message: 'Jira API token updated successfully' };
  }
}

