import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { FieldAssignmentDto, SkipConditionDto } from './update-jira-sync-config.dto';

export class ProjectConfigResponseDto {
  @ApiProperty({ example: 'TES' })
  projectKey!: string;

  @ApiProperty({ example: ['Story', 'Task'] })
  allowedIssueTypes!: string[];

  @ApiProperty({ example: ['Ready for Testing'] })
  triggerStatuses!: string[];

  @ApiProperty({ example: 'manual', enum: ['auto', 'manual'] })
  syncMode!: 'auto' | 'manual';

  @ApiProperty({ type: [FieldAssignmentDto] })
  fieldsToExtract!: any[];

  @ApiProperty({ type: [SkipConditionDto] })
  conditions!: any[];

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

export class ProjectMetaField {
  @ApiProperty({ example: 'description' })
  id!: string;

  @ApiProperty({ example: 'Description' })
  name!: string;

  @ApiProperty({ example: true })
  custom!: boolean;
}

export class ProjectMetaResponseDto {
  @ApiProperty({ example: 'TES' })
  projectKey!: string;

  @ApiProperty({ type: [ProjectMetaIssueType] })
  issueTypes!: ProjectMetaIssueType[];

  @ApiProperty({ type: [ProjectMetaStatus] })
  statuses!: ProjectMetaStatus[];

  @ApiProperty({ type: [ProjectMetaField] })
  fields!: ProjectMetaField[];
}
