import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Update Jira Token DTO
 *
 * Used for storing/updating User's encrypted Jira API token
 * (PATCH /api/v1/users/:id/jira-token).
 *
 * Per backend.md Section 8.4:
 * - Token is encrypted with AES-256-GCM before storage
 * - Validation call to Jira API before storing
 * - Old token overwritten (not versioned)
 */
export class UpdateJiraTokenDto {
  @ApiProperty({
    example: 'ATATT3xFfGF0...',
    description: 'Jira Cloud API token',
  })
  @IsString()
  @MinLength(10)
  jiraApiToken!: string;

  @ApiProperty({
    example: 'user@company.com',
    description: 'Jira account email used with this token',
  })
  @IsString()
  @MinLength(5)
  jiraEmail!: string;
}
