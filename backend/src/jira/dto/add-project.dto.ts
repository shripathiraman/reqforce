import { IsString, IsUrl, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Add Project DTO
 *
 * Used for adding a Jira project to monitoring (POST /api/v1/jira/projects).
 */
export class AddProjectDto {
  @ApiProperty({ example: 'PROJ', description: 'Jira project key' })
  @IsString()
  projectKey!: string;

  @ApiProperty({ example: 'My Project', description: 'Project display name' })
  @IsString()
  projectName!: string;

  @ApiPropertyOptional({
    example: 'https://your-org.atlassian.net',
    description: 'Jira instance URL (defaults to configured base URL)',
  })
  @IsOptional()
  @IsString()
  jiraUrl?: string;

  @ApiPropertyOptional({ example: true, description: 'Enable automatic polling' })
  @IsOptional()
  @IsBoolean()
  pollingEnabled?: boolean;
}
