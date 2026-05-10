import { ApiProperty } from '@nestjs/swagger';

export class ProjectConfigResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  projectId!: string;

  @ApiProperty()
  templateId!: string;

  @ApiProperty({ nullable: true })
  ruleOverrides!: any[] | null;

  @ApiProperty({ nullable: true })
  promptOverrideTags!: string[] | null;

  @ApiProperty({ nullable: true })
  customPrompt!: string | null;

  @ApiProperty()
  thresholdBlocker!: number;

  @ApiProperty()
  thresholdRefinement!: number;

  @ApiProperty()
  ruleEngineWeight!: number;

  @ApiProperty()
  llmAdjustmentWeight!: number;

  @ApiProperty()
  strategyMapping!: Record<string, string>;

  @ApiProperty()
  llmModel!: string;

  @ApiProperty()
  llmMaxTokens!: number;

  @ApiProperty()
  llmConfidenceThreshold!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdBy!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class ConfigVersionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  configId!: string;

  @ApiProperty()
  changedBy!: string;

  @ApiProperty({ nullable: true })
  changeSummary!: string | null;

  @ApiProperty()
  isCurrent!: boolean;

  @ApiProperty()
  canRollback!: boolean;

  @ApiProperty()
  createdAt!: Date;
}

export class ConfigTestResultDto {
  @ApiProperty()
  ticketKey!: string;

  @ApiProperty()
  summary!: string;

  @ApiProperty()
  oldScore!: number;

  @ApiProperty()
  newRuleScore!: number;

  @ApiProperty()
  delta!: number;

  @ApiProperty()
  changed!: boolean;

  @ApiProperty({ type: [String] })
  firedRules!: string[];
}
