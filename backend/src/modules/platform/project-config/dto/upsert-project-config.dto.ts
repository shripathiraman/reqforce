import {
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  IsBoolean,
  IsObject,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ScoringRuleDto } from '../../../workspace/templates/dto/create-template.dto';

export class UpsertProjectConfigDto {
  @ApiProperty({ example: 'template-uuid', description: 'ID of the template to inherit from' })
  @IsString()
  templateId!: string;

  @ApiProperty({
    type: [ScoringRuleDto],
    required: false,
    description: 'Full replacement rule set. Null means inherit all rules from template.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScoringRuleDto)
  ruleOverrides?: ScoringRuleDto[] | null;

  @ApiProperty({
    type: [String],
    required: false,
    description: 'IDs of instruction tags to apply to the base LLM prompt.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  promptOverrideTags?: string[] | null;

  @ApiProperty({
    required: false,
    description: 'Fully custom LLM system prompt. Overrides base + tags when set.',
  })
  @IsOptional()
  @IsString()
  customPrompt?: string | null;

  @ApiProperty({ example: 3, required: false, description: 'Score <= this value → BLOCKER' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  thresholdBlocker?: number;

  @ApiProperty({ example: 7, required: false, description: 'Score <= this value → REFINEMENT; above → READY' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  thresholdRefinement?: number;

  @ApiProperty({ example: 0.6, required: false, description: 'Rule engine weight (0-1). Must sum to 1 with llmAdjustmentWeight.' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  ruleEngineWeight?: number;

  @ApiProperty({ example: 0.4, required: false, description: 'LLM adjustment weight (0-1). Must sum to 1 with ruleEngineWeight.' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  llmAdjustmentWeight?: number;

  @ApiProperty({ example: 'claude-opus-4-6', required: false })
  @IsOptional()
  @IsString()
  llmModel?: string;

  @ApiProperty({ example: 1500, required: false })
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(4096)
  llmMaxTokens?: number;

  @ApiProperty({ example: 70, required: false, description: 'Only trust LLM adjustment when confidence >= this threshold (0-100).' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  llmConfidenceThreshold?: number;

  @ApiProperty({
    example: { '0-3': 'MAJOR_REVISION', '4-6': 'QUICK_FIX', '7-9': 'READY' },
    required: false,
    description: 'Maps score ranges to improvement strategies. Keys are "lo-hi" score ranges.',
  })
  @IsOptional()
  @IsObject()
  strategyMapping?: Record<string, string>;

  @ApiProperty({ example: '2 weeks focused review', required: false, description: 'Describes what changed, stored in version history.' })
  @IsOptional()
  @IsString()
  changeSummary?: string;
}
