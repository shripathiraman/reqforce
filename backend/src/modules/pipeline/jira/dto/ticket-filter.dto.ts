import { IsOptional, IsString, IsEnum, IsInt, Min, Max } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { JiraTicketStatus } from '../entities/jira-ticket.entity';

export const REQ_SCORE_LABELS = ['Auto-Generate Ready', 'Needs Improvement', 'Poor', 'Unscored'] as const;
export type ReqScoreLabel = typeof REQ_SCORE_LABELS[number];

/**
 * Ticket Filter DTO
 *
 * Used for filtering and paginating Jira tickets (GET /api/v1/jira/tickets).
 */
export class TicketFilterDto {
  @ApiPropertyOptional({ example: 'PROJ', description: 'Filter by project key' })
  @IsOptional()
  @IsString()
  projectKey?: string;

  @ApiPropertyOptional({ enum: JiraTicketStatus, description: 'Filter by ticket status' })
  @IsOptional()
  @IsEnum(JiraTicketStatus)
  status?: JiraTicketStatus;

  @ApiPropertyOptional({ example: 'Authentication', description: 'Filter by module' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiPropertyOptional({ example: 'Story', description: 'Filter by Jira issue type (Story, Bug, Task, Epic, Sub-task)' })
  @IsOptional()
  @IsString()
  issueType?: string;

  @ApiPropertyOptional({ example: 'login', description: 'Search in summary and description' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    enum: REQ_SCORE_LABELS,
    description: 'Filter by requirement score label (Auto-Generate Ready, Needs Improvement, Poor, Unscored)',
  })
  @IsOptional()
  @IsEnum(REQ_SCORE_LABELS)
  reqScoreLabel?: ReqScoreLabel;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;
}
