import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsIn, IsOptional, IsString, ValidateNested } from 'class-validator';
import { CONDITION_OPERATORS, CONDITIONABLE_FIELDS, ConditionOperator } from '../interfaces/skip-condition.interface';
import { FIELD_ROLES, FieldRole } from '../interfaces/field-assignment.interface';

export class SkipConditionDto {
  @ApiPropertyOptional({ example: 'abc123', description: 'Client-side key, ignored by backend' })
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional({ example: 'acceptanceCriteria', enum: CONDITIONABLE_FIELDS })
  @IsString()
  @IsIn(CONDITIONABLE_FIELDS)
  field!: string;

  @ApiPropertyOptional({ example: 'isEmpty' })
  @IsIn(CONDITION_OPERATORS)
  operator!: ConditionOperator;

  @ApiPropertyOptional({ example: 'wont-test' })
  @IsOptional()
  @IsString()
  value?: string;
}

export class FieldAssignmentDto {
  @ApiPropertyOptional({ example: 'description' })
  @IsString()
  id!: string;

  @ApiPropertyOptional({ example: 'primary', enum: FIELD_ROLES })
  @IsIn(FIELD_ROLES)
  role!: FieldRole;

  @ApiPropertyOptional({ example: 'acceptanceCriteria', description: 'System column this field maps to' })
  @IsOptional()
  @IsString()
  mapTo?: string;
}


export class UpdateJiraSyncConfigDto {
  @ApiPropertyOptional({ example: 'auto', description: 'Per-project sync mode' })
  @IsOptional()
  @IsIn(['auto', 'manual'])
  syncMode?: 'auto' | 'manual';

  @ApiPropertyOptional({ example: ['Story', 'Task'], description: 'Issue types to monitor' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  issueTypes?: string[];

  @ApiPropertyOptional({ example: ['Ready for Testing', 'In Review'], description: 'Statuses that trigger test generation. Applied to both incremental polls and full syncs — leave empty to process all statuses.' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  statusTriggers?: string[];

  @ApiPropertyOptional({
    type: [FieldAssignmentDto],
    description: 'Fields to send to LLM with their role (primary = extraction focus, context = supplementary, excluded = omit)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldAssignmentDto)
  fieldsToExtract?: FieldAssignmentDto[];

  @ApiPropertyOptional({ type: [SkipConditionDto], description: 'Skip rules evaluated before LLM call' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SkipConditionDto)
  conditions?: SkipConditionDto[];
}
