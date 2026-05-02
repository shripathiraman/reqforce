import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ProjectConfigService } from './project-config.service';
import { ConfigTestingService } from './config-testing.service';
import { UpsertProjectConfigDto } from './dto/upsert-project-config.dto';
import {
  ProjectConfigResponseDto,
  ConfigVersionResponseDto,
  ConfigTestResultDto,
} from './dto/project-config-response.dto';
import { ScoringRule } from '../templates/entities/template.entity';

@ApiTags('project-scoring-config')
@ApiBearerAuth('bearer')
@Controller('projects/:projectId/scoring-config')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProjectConfigController {
  constructor(
    private readonly projectConfigService: ProjectConfigService,
    private readonly configTestingService: ConfigTestingService,
  ) {}

  @Get()
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ summary: 'Get the active scoring config for a project' })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, type: ProjectConfigResponseDto })
  @ApiResponse({ status: 404, description: 'No config found for this project' })
  findOne(@Param('projectId') projectId: string) {
    return this.projectConfigService.findByProject(projectId);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create scoring config for a project (first time setup)' })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiResponse({ status: 201, type: ProjectConfigResponseDto })
  @ApiResponse({ status: 409, description: 'Config already exists — use PUT to update' })
  create(
    @Param('projectId') projectId: string,
    @Body() dto: UpsertProjectConfigDto,
    @Request() req: any,
  ) {
    return this.projectConfigService.create(projectId, dto, req.user.id);
  }

  @Put()
  @Roles('admin')
  @ApiOperation({ summary: 'Update scoring config for a project (auto-saves a version)' })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, type: ProjectConfigResponseDto })
  update(
    @Param('projectId') projectId: string,
    @Body() dto: UpsertProjectConfigDto,
    @Request() req: any,
  ) {
    return this.projectConfigService.update(projectId, dto, req.user.id);
  }

  @Get('history')
  @Roles('admin', 'qa_lead')
  @ApiOperation({ summary: 'Get version history for a project scoring config' })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, type: [ConfigVersionResponseDto] })
  getHistory(@Param('projectId') projectId: string) {
    return this.projectConfigService.getHistory(projectId);
  }

  @Get('versions/:versionId')
  @Roles('admin', 'qa_lead')
  @ApiOperation({ summary: 'Get a specific version snapshot (includes full config)' })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiParam({ name: 'versionId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, type: ConfigVersionResponseDto })
  getVersion(
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.projectConfigService.getVersion(projectId, versionId);
  }

  @Post('rollback')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Roll back a project config to a previous version' })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiBody({ schema: { example: { versionId: 'uuid' } } })
  @ApiResponse({ status: 200, type: ProjectConfigResponseDto })
  rollback(
    @Param('projectId') projectId: string,
    @Body() body: { versionId: string },
    @Request() req: any,
  ) {
    return this.projectConfigService.rollback(projectId, body.versionId, req.user.id);
  }

  @Post('test')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Dry-run proposed rules against recent scored tickets — no DB writes, no LLM calls',
  })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of recent tickets to test (default 10, max 20)' })
  @ApiBody({ schema: { example: { rules: [] } } })
  @ApiResponse({ status: 200, type: [ConfigTestResultDto] })
  testConfig(
    @Param('projectId') projectId: string,
    @Body() body: { rules: ScoringRule[] },
    @Query('limit') limit?: string,
  ) {
    const safeLimit = Math.min(parseInt(limit ?? '10', 10) || 10, 20);
    return this.configTestingService.testRules(projectId, body.rules, safeLimit);
  }
}
