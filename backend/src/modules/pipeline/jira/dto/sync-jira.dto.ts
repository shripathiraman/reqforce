import { IsOptional, IsString, IsArray, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Sync Jira DTO
 *
 * Used for triggering a manual Jira sync (POST /api/v1/jira/sync).
 */
export class SyncJiraDto {
  @ApiPropertyOptional({
    example: ['PROJ', 'TEAM'],
    description: 'Specific project keys to sync. If empty, syncs all configured projects.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  projectKeys?: string[];

  @ApiPropertyOptional({
    example: true,
    description: 'When true, fetches all tickets regardless of last-updated time. Default is incremental (last 3 min).',
  })
  @IsOptional()
  @IsBoolean()
  fullSync?: boolean;
}
