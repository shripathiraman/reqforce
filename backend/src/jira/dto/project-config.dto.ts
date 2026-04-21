import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';

export class SaveProjectConfigDto {
  @ApiPropertyOptional({ example: ['Story', 'Task'], description: 'Issue types to sync. Empty array = all types allowed.' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedIssueTypes?: string[];

  @ApiPropertyOptional({ example: ['Ready for Testing', 'In Review'], description: 'Jira statuses that trigger sync. Empty array = all statuses allowed.' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  triggerStatuses?: string[];

  @ApiPropertyOptional({ example: false, description: 'Auto-generate test cases when a ticket matches the configured filters via webhook.' })
  @IsOptional()
  @IsBoolean()
  autoGenerate?: boolean;
}

export class ProjectConfigResponseDto {
  @ApiProperty({ example: 'TES' })
  projectKey!: string;

  @ApiProperty({ example: ['Story', 'Task'] })
  allowedIssueTypes!: string[];

  @ApiProperty({ example: ['Ready for Testing'] })
  triggerStatuses!: string[];

  @ApiProperty({ example: false })
  autoGenerate!: boolean;

  @ApiProperty()
  updatedAt!: Date;
}

export class ProjectMetaIssueType {
  @ApiProperty({ example: 'Story' })
  name!: string;

  @ApiPropertyOptional({ example: 'story' })
  iconUrl?: string;
}

export class ProjectMetaStatus {
  @ApiProperty({ example: 'Ready for Testing' })
  name!: string;

  @ApiPropertyOptional({ example: 'indeterminate' })
  statusCategory?: string;
}

export class ProjectMetaResponseDto {
  @ApiProperty({ example: 'TES' })
  projectKey!: string;

  @ApiProperty({ type: [ProjectMetaIssueType] })
  issueTypes!: ProjectMetaIssueType[];

  @ApiProperty({ type: [ProjectMetaStatus] })
  statuses!: ProjectMetaStatus[];
}
