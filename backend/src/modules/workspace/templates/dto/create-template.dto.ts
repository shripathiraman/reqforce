import {
  IsString,
  IsBoolean,
  IsOptional,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
  Max,
  IsIn,
  IsNotEmpty,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class RuleConditionDto {
  @ApiProperty({ enum: ['title', 'description', 'businessValue', 'acceptanceCriteria', 'constraints'] })
  @IsString()
  @IsIn(['title', 'description', 'businessValue', 'acceptanceCriteria', 'constraints'])
  field!: string;

  @ApiProperty({ enum: ['equals', 'contains', 'greaterThan', 'lessThan', 'startsWith', 'endsWith', 'isEmpty', 'isNotEmpty'] })
  @IsString()
  @IsIn(['equals', 'contains', 'greaterThan', 'lessThan', 'startsWith', 'endsWith', 'isEmpty', 'isNotEmpty'])
  operator!: string;

  @ApiProperty({ example: '3' })
  @IsString()
  @IsNotEmpty()
  value!: string;
}

export class ScoringRuleDto {
  @ApiProperty({ example: 'rule-uuid' })
  @IsString()
  @IsNotEmpty()
  id!: string;

  @ApiProperty({ example: 'Business Value Keywords' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ type: RuleConditionDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => RuleConditionDto)
  condition?: RuleConditionDto;

  @ApiProperty({ type: [RuleConditionDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RuleConditionDto)
  conditions?: RuleConditionDto[];

  @ApiProperty({ enum: ['AND', 'OR'], required: false })
  @IsOptional()
  @IsIn(['AND', 'OR'])
  logicJoin?: 'AND' | 'OR';

  @ApiProperty({ example: 2, minimum: 0, maximum: 9 })
  @IsNumber()
  @Min(0)
  @Max(9)
  points!: number;
}

export class InstructionTagDto {
  @ApiProperty({ example: 'tag-uuid' })
  @IsString()
  @IsNotEmpty()
  id!: string;

  @ApiProperty({ example: 'Strict' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'Enforce high standards, penalise vague ACs' })
  @IsString()
  description!: string;

  @ApiProperty({ example: 'Be strict: if any AC is vague, reduce score by 1.' })
  @IsString()
  promptAddition!: string;
}

export class CreateTemplateDto {
  @ApiProperty({ example: 'Business Value Template' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'Scores stories heavily on quantifiable business value', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'uuid-of-parent', required: false, nullable: true, description: 'Optional parent template to inherit rules and tags from' })
  @IsOptional()
  @IsUUID()
  parentTemplateId?: string | null;

  @ApiProperty({ example: 'financial_services', required: false, nullable: true })
  @IsOptional()
  @IsString()
  industry?: string | null;

  @ApiProperty({ enum: ['standard', 'premium'], required: false, default: 'standard' })
  @IsOptional()
  @IsIn(['standard', 'premium'])
  tier?: 'standard' | 'premium';

  @ApiProperty({ type: [ScoringRuleDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScoringRuleDto)
  rules?: ScoringRuleDto[];

  @ApiProperty({ example: 'You are a Senior QA Analyst validating a requirement...', required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  llmPromptBase?: string;

  @ApiProperty({ example: 'requirement-scoring-v1', required: false, nullable: true })
  @IsOptional()
  @IsString()
  langfusePromptName?: string | null;

  @ApiProperty({ type: [InstructionTagDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InstructionTagDto)
  llmInstructionTags?: InstructionTagDto[];
}
