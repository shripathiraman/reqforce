import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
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
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { TemplateResponseDto } from './dto/template-response.dto';

@ApiTags('scoring-templates')
@ApiBearerAuth('bearer')
@Controller('templates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ 
    summary: 'List all scoring templates',
    description: 'Returns a list of all scoring templates, including both system-provided built-in templates and user-created custom templates.'
  })
  @ApiResponse({ status: 200, description: 'List of all scoring templates', type: [TemplateResponseDto] })
  findAll() {
    return this.templatesService.findAll();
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
}
