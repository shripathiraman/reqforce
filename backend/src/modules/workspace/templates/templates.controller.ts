import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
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
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { TemplateResponseDto } from './dto/template-response.dto';

@ApiTags('scoring-templates')
@ApiBearerAuth('bearer')
@Controller('templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({
    summary: 'List all scoring templates',
    description: 'Returns all scoring templates. Optionally filter by industry (e.g. financial_services, healthcare, gaming, ecommerce, generic) and/or tier (standard | premium).'
  })
  @ApiQuery({ name: 'industry', required: false, type: String, example: 'healthcare' })
  @ApiQuery({ name: 'tier', required: false, enum: ['standard', 'premium'] })
  @ApiResponse({ status: 200, description: 'List of scoring templates', type: [TemplateResponseDto] })
  findAll(
    @Query('industry') industry?: string,
    @Query('tier') tier?: string,
  ) {
    return this.templatesService.findAll(industry, tier);
  }

  @Get('builtin')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({
    summary: 'List built-in scoring templates',
    description: 'Returns only the system-provided (read-only) scoring templates that cannot be deleted or modified.'
  })
  @ApiResponse({ status: 200, description: 'List of built-in scoring templates', type: [TemplateResponseDto] })
  findBuiltin() {
    return this.templatesService.findBuiltin();
  }

  @Get('premium')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({
    summary: 'List premium scoring templates',
    description: 'Returns compliance-grade and industry-specific premium templates (HIPAA, PCI-DSS, Financial Services, etc.).'
  })
  @ApiResponse({ status: 200, description: 'List of premium templates', type: [TemplateResponseDto] })
  findPremium() {
    return this.templatesService.findPremium();
  }

  @Get('industry/:industry')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({
    summary: 'List templates for a specific industry',
    description: 'Returns templates scoped to an industry vertical. Valid values: financial_services, healthcare, gaming, ecommerce, generic.'
  })
  @ApiParam({ name: 'industry', type: String, example: 'financial_services' })
  @ApiResponse({ status: 200, description: 'Templates for the requested industry', type: [TemplateResponseDto] })
  findByIndustry(@Param('industry') industry: string) {
    return this.templatesService.findByIndustry(industry);
  }

  @Get(':id')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ 
    summary: 'Get a single template by ID',
    description: 'Returns the full details of a specific scoring template including its rules, weights, and metadata.'
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Internal template UUID' })
  @ApiResponse({ status: 200, description: 'Scoring template details', type: TemplateResponseDto })
  @ApiResponse({ status: 404, description: 'Template not found' })
  findOne(@Param('id') id: string) {
    return this.templatesService.findOne(id);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create a custom scoring template' })
  @ApiResponse({ status: 201, type: TemplateResponseDto })
  create(@Body() dto: CreateTemplateDto, @Request() req: any) {
    return this.templatesService.create(dto, req.user.id);
  }

  @Put(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update a custom scoring template' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, type: TemplateResponseDto })
  @ApiResponse({ status: 400, description: 'Cannot modify built-in templates' })
  update(@Param('id') id: string, @Body() dto: UpdateTemplateDto) {
    return this.templatesService.update(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a custom scoring template' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 204, description: 'Template deleted' })
  @ApiResponse({ status: 400, description: 'Cannot delete built-in templates' })
  remove(@Param('id') id: string) {
    return this.templatesService.remove(id);
  }

  @Get(':id/prompt')
  @Roles('admin', 'qa_lead')
  @ApiOperation({ summary: 'Fetch the linked Langfuse prompt for this template' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getPrompt(@Param('id') id: string) {
    return this.templatesService.getPromptFromLangfuse(id);
  }

  @Post(':id/prompt/sync')
  @Roles('admin')
  @ApiOperation({ summary: 'Sync the local prompt text to Langfuse as a new version' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  syncPrompt(@Param('id') id: string, @Body('prompt') prompt: string) {
    return this.templatesService.syncPromptToLangfuse(id, prompt);
  }
}
