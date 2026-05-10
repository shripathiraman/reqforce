import { IsOptional, IsString, IsEnum, IsInt, Min, Max, IsArray } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { TestCaseType, TestCasePriority, TestCaseStatus } from '../../../pipeline/generator/entities/test-case.entity';

/**
 * Test Case Filter DTO
 *
 * Used for filtering and paginating test cases (GET /api/v1/test-cases).
 * Per backend.md Section 3.5.
 */
export class TestCaseFilterDto {
  @ApiPropertyOptional({ enum: TestCaseStatus })
  @IsOptional()
  @IsEnum(TestCaseStatus)
  status?: TestCaseStatus;

  @ApiPropertyOptional({ enum: TestCaseType })
  @IsOptional()
  @IsEnum(TestCaseType)
  type?: TestCaseType;

  @ApiPropertyOptional({ enum: TestCasePriority })
  @IsOptional()
  @IsEnum(TestCasePriority)
  priority?: TestCasePriority;

  @ApiPropertyOptional({ example: 'Authentication' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiPropertyOptional({ example: 'PROJ-123', description: 'Filter by Jira ticket key' })
  @IsOptional()
  @IsString()
  storyKey?: string;

  @ApiPropertyOptional({ example: 'login', description: 'Search in title' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;
}
