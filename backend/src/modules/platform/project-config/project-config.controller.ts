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
  UseInterceptors,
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
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';
import { ProjectConfigService } from './project-config.service';
import { ConfigTestingService } from './config-testing.service';
import { UpsertProjectConfigDto } from './dto/upsert-project-config.dto';
import {
  ProjectConfigResponseDto,
  ConfigVersionResponseDto,
  ConfigTestResultDto,
} from './dto/project-config-response.dto';
import { RollbackConfigDto, TestRulesDto } from './dto/project-config-requests.dto';
import { ScoringRule } from '../../workspace/templates/entities/template.entity';

@ApiTags('project-scoring-config')
@ApiBearerAuth('bearer')
@Controller('projects/:projectId/scoring-config')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class ProjectConfigController {
  constructor(
    private readonly projectConfigService: ProjectConfigService,
    private readonly configTestingService: ConfigTestingService,
  ) {}

  @Get()
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ 
    summary: 'Get the active scoring config for a project',
    description: 'Retrieves the currently active scoring rules, weights, and configuration for a specific project. This config is used for all requirement scoring within the project.'
  })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid', description: 'Internal project UUID' })
  @ApiResponse({ status: 200, description: 'Active project scoring configuration', type: ProjectConfigResponseDto })
  @ApiResponse({ status: 404, description: 'No config found for this project' })
  findOne(@Param('projectId') projectId: string) {
    return this.projectConfigService.findByProject(projectId);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ 
    summary: 'Create scoring config for a project',
    description: 'Initializes the scoring configuration for a project for the first time. Cannot be used if a config already exists.'
  })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid', description: 'Internal project UUID' })
  @ApiResponse({ status: 201, description: 'Config successfully created', type: ProjectConfigResponseDto })
  @ApiResponse({ status: 409, description: 'Config already exists for this project — use PUT to update' })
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
  @ApiOperation({ 
    summary: 'Roll back a project config to a previous version',
    description: 'Restores a previously saved version of the project scoring configuration. This creates a NEW version entry that is a copy of the specified historical version.'
  })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid', description: 'Internal project UUID' })
  @ApiBody({ type: RollbackConfigDto })
  @ApiResponse({ status: 200, description: 'Config rolled back successfully', type: ProjectConfigResponseDto })
  rollback(
    @Param('projectId') projectId: string,
    @Body() dto: RollbackConfigDto,
    @Request() req: any,
  ) {
    return this.projectConfigService.rollback(projectId, dto.versionId, req.user.id);
  }

  @Post('test')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Dry-run proposed rules against recent scored tickets',
    description: 'Evaluates a set of scoring rules against recently scored tickets in the project. This is a local computation that does not call LLMs or write to the database. Useful for verifying rule logic before saving.'
  })
  @ApiParam({ name: 'projectId', type: String, format: 'uuid', description: 'Internal project UUID' })
  @ApiBody({ type: TestRulesDto })
  @ApiResponse({ status: 200, description: 'Dry-run results for each tested ticket', type: [ConfigTestResultDto] })
  testConfig(
    @Param('projectId') projectId: string,
    @Body() dto: TestRulesDto,
  ) {
    const safeLimit = Math.min(dto.limit ?? 10, 20);
    return this.configTestingService.testRules(projectId, dto.rules, safeLimit);
  }
}
