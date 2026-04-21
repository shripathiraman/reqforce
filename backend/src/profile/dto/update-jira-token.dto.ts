import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateMyJiraTokenDto {
  @ApiPropertyOptional({
    description: 'Personal Jira API token. Empty string clears the saved token; omitted keeps current token.',
    example: 'ATATT3xFfGF0...',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  jiraApiToken?: string;
}
