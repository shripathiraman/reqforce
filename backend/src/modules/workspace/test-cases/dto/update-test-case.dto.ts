import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsInt,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { TestCasePriority } from '../../../pipeline/generator/entities/test-case.entity';

/**
 * Update Test Step DTO (nested)
 */
class UpdateTestStepDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  stepNumber?: number;

  @ApiPropertyOptional({ example: 'Navigate to the login page' })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional({ example: 'URL: /login' })
  @IsOptional()
  @IsString()
  inputData?: string;

  @ApiPropertyOptional({ example: 'Login page loads with OAuth2 button' })
  @IsOptional()
  @IsString()
  expectedResult?: string;

  @ApiPropertyOptional({ example: 'User is not authenticated' })
  @IsOptional()
  @IsString()
  precondition?: string;
}

/**
 * Update Test Case DTO
 *
 * Used for inline editing (PATCH /api/v1/test-cases/:id).
 * Per backend.md Section 3.5: title, steps, priority, module.
 */
export class UpdateTestCaseDto {
  @ApiPropertyOptional({ example: 'Verify successful OAuth2 login with Google' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ example: 'Authentication' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiPropertyOptional({ enum: TestCasePriority })
  @IsOptional()
  @IsEnum(TestCasePriority)
  priority?: TestCasePriority;

  @ApiPropertyOptional({ example: ['oauth2', 'login'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ type: [UpdateTestStepDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateTestStepDto)
  steps?: UpdateTestStepDto[];
}
