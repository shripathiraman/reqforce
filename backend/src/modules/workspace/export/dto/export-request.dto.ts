import { IsEnum, IsOptional, IsString, IsArray, IsBoolean, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExportFormat } from '../entities/export-job.entity';

/**
 * Nested export filters DTO
 */
export class ExportFiltersDto {
  @ApiPropertyOptional({ example: 'pending_review', description: 'Filter by test case status' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 'high', description: 'Filter by priority' })
  @IsOptional()
  @IsString()
  priority?: string;

  @ApiPropertyOptional({ example: 'positive', description: 'Filter by test case type' })
  @IsOptional()
  @IsString()
  testCaseType?: string;

  @ApiPropertyOptional({ example: 'Authentication', description: 'Filter by module' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiPropertyOptional({ example: '2026-01-01', description: 'Filter from date (ISO)' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Filter to date (ISO)' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ example: 'TES-1, TES-5', description: 'Filter by Jira ticket keys (comma-separated)' })
  @IsOptional()
  @IsString()
  ticketKey?: string;
}

/**
 * Nested export config DTO
 */
export class ExportConfigDto {
  @ApiPropertyOptional({ example: true, description: 'Include test steps' })
  @IsOptional()
  @IsBoolean()
  includeSteps?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Include metadata fields' })
  @IsOptional()
  @IsBoolean()
  includeMetadata?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Include tags' })
  @IsOptional()
  @IsBoolean()
  includeTags?: boolean;

  @ApiPropertyOptional({ example: false, description: 'Include generation cost info' })
  @IsOptional()
  @IsBoolean()
  includeCost?: boolean;

  @ApiPropertyOptional({ example: false, description: 'Include generation history' })
  @IsOptional()
  @IsBoolean()
  includeHistory?: boolean;
}

/**
 * Export Request DTO
 *
 * Used for requesting an export (POST /api/v1/export).
 * Accepts nested filters and config objects from the frontend.
 */
export class ExportRequestDto {
  @ApiProperty({ enum: ExportFormat, description: 'Export format' })
  @IsEnum(ExportFormat)
  format!: ExportFormat;

  @ApiPropertyOptional({
    example: ['uuid-1', 'uuid-2'],
    description: 'Specific test case IDs to export. If empty, exports all matching filters.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  testCaseIds?: string[];

  @ApiPropertyOptional({ type: ExportFiltersDto, description: 'Filter criteria for test cases' })
  @IsOptional()
  @ValidateNested()
  @Type(() => ExportFiltersDto)
  filters?: ExportFiltersDto;

  @ApiPropertyOptional({ type: ExportConfigDto, description: 'Export configuration options' })
  @IsOptional()
  @ValidateNested()
  @Type(() => ExportConfigDto)
  config?: ExportConfigDto;

  @ApiPropertyOptional({
    example: 'Sprint 14 – Billing Module',
    description: 'Human-readable export name. Auto-generated if blank.',
  })
  @IsOptional()
  @IsString()
  exportName?: string;

  // Legacy flat fields (kept for backward compatibility)
  @ApiPropertyOptional({ example: 'pending_review', description: 'Filter by status (legacy flat field)' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 'Authentication', description: 'Filter by module (legacy flat field)' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiPropertyOptional({ example: 'PROJ-123', description: 'Filter by story key (legacy flat field)' })
  @IsOptional()
  @IsString()
  storyKey?: string;
}
