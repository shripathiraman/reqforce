import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUrl, Length } from 'class-validator';

export class UpdateProjectDto {
  @ApiPropertyOptional({ example: 'TES', description: 'Unique alias for the Jira project' })
  @IsOptional()
  @IsString()
  @Length(2, 50)
  projectKey?: string;

  @ApiPropertyOptional({ example: 'Test Project', description: 'Name of the Jira project' })
  @IsOptional()
  @IsString()
  @Length(2, 255)
  projectName?: string;

  @ApiPropertyOptional({ example: 'https://your-domain.atlassian.net', description: 'Base URL for the Jira instance' })
  @IsOptional()
  @IsString()
  jiraUrl?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  pollingEnabled?: boolean;
}
