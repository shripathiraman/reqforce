import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JiraTicketStatus } from '../entities/jira-ticket.entity';

export class JiraTicketResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: 'PROJ-123' })
  jiraKey!: string;

  @ApiProperty({ example: '10042' })
  jiraId!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  projectId!: string;

  @ApiProperty({ example: 'As a user I want to login with OAuth2' })
  summary!: string;

  @ApiPropertyOptional({ example: 'Detailed description of the user story...', nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ example: 'In Progress', nullable: true })
  jiraStatus!: string | null;

  @ApiPropertyOptional({ example: 'High', nullable: true })
  priority!: string | null;

  @ApiPropertyOptional({ example: 'PROJ', nullable: true })
  projectKey!: string | null;

  @ApiPropertyOptional({ example: 'https://your-org.atlassian.net/browse/PROJ-123', nullable: true })
  externalUrl!: string | null;

  @ApiPropertyOptional({ example: 'Authentication', nullable: true })
  module!: string | null;

  @ApiPropertyOptional({ example: ['User can login via Google', 'Session token is stored'], nullable: true })
  acceptanceCriteria!: string[] | null;

  @ApiPropertyOptional({ example: 'john.doe@example.com', nullable: true })
  assignee!: string | null;

  @ApiPropertyOptional({ example: 'jane.smith@example.com', nullable: true })
  reporter!: string | null;

  @ApiPropertyOptional({ example: 'Story', nullable: true })
  issueType!: string | null;

  @ApiPropertyOptional({ example: 5, nullable: true })
  storyPoints!: number | null;

  @ApiPropertyOptional({ example: ['backend', 'authentication'], nullable: true })
  labels!: string[] | null;

  @ApiPropertyOptional({ nullable: true })
  customFields!: Record<string, unknown> | null;

  @ApiPropertyOptional({ nullable: true })
  parsedFields!: Record<string, unknown> | null;

  @ApiProperty({ enum: JiraTicketStatus, example: JiraTicketStatus.READY_FOR_GENERATION })
  status!: JiraTicketStatus;

  @ApiPropertyOptional({ nullable: true })
  requirementScore!: number | null;

  @ApiPropertyOptional({ nullable: true })
  requirementScorePct!: number | null;

  @ApiPropertyOptional({ example: 'Auto-Generate Ready', nullable: true })
  requirementScoreLabel?: string;

  @ApiPropertyOptional({ nullable: true })
  fetchedAt!: Date | null;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-04-16T15:30:00.000Z' })
  updatedAt!: Date;

  @ApiProperty({ example: '00000000-0000-0000-0000-000000000001' })
  tenantId!: string;
}

export class PaginatedTicketsResponseDto {
  @ApiProperty({ type: [JiraTicketResponseDto] })
  data!: JiraTicketResponseDto[];

  @ApiProperty({
    example: { page: 1, pageSize: 20, total: 85, totalPages: 5 },
  })
  pagination!: { page: number; pageSize: number; total: number; totalPages: number };
}

export class JiraProjectResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: 'PROJ' })
  projectKey!: string;

  @ApiProperty({ example: 'My Project' })
  projectName!: string;


  @ApiProperty({ example: true })
  pollingEnabled!: boolean;

  @ApiProperty({ example: ['Story', 'Task'] })
  allowedIssueTypes!: string[];

  @ApiProperty({ example: ['Ready for Testing'] })
  triggerStatuses!: string[];

  @ApiProperty({ example: 'manual', enum: ['auto', 'manual'] })
  syncMode!: 'auto' | 'manual';

  @ApiProperty({ example: '2026-01-15T10:30:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '00000000-0000-0000-0000-000000000001' })
  tenantId!: string;
}

export class JiraSyncResponseDto {
  @ApiProperty({ example: 15, description: 'Number of tickets synced' })
  syncedCount!: number;

  @ApiProperty({ example: 3, description: 'Number of new tickets discovered' })
  newCount!: number;

  @ApiProperty({ example: 12, description: 'Number of existing tickets updated' })
  updatedCount!: number;
}

export class JiraTokenValidationResponseDto {
  @ApiProperty({ example: true })
  valid!: boolean;

  @ApiPropertyOptional({ example: 'Token validated successfully' })
  message?: string;
}

export class JiraTicketStatsResponseDto {
  @ApiProperty({ example: 20 })
  total!: number;

  @ApiProperty({ example: 5 })
  ready!: number;

  @ApiProperty({ example: 15 })
  new!: number;

  @ApiProperty({ example: 0, description: 'Tickets with at least one completed generation job' })
  generated!: number;

  @ApiProperty({ example: 0, description: 'Tickets currently in generation processing state' })
  inProgress!: number;

  @ApiProperty({ example: 0, description: 'Tickets with failed generation jobs' })
  failed!: number;

  @ApiPropertyOptional({ example: '2026-04-14T12:00:00.000Z', nullable: true })
  lastSyncedAt!: Date | null;

  @ApiPropertyOptional({ example: 'qa.lead@reqforge.dev', nullable: true })
  lastSyncedBy!: string | null;
}

export class JiraWebhookResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: 'My Project Webhook' })
  name!: string;

  @ApiProperty({ example: 'https://your-api.com/api/v1/jira/webhooks/receive/550e8400...' })
  callbackUrl!: string;

  @ApiProperty({ example: ['jira:issue_created', 'jira:issue_updated'] })
  events!: string[];

  @ApiPropertyOptional({ example: 'PROJ', nullable: true })
  projectKey!: string | null;

  @ApiProperty({ example: true })
  active!: boolean;

  @ApiProperty({ example: 0 })
  triggerCount!: number;

  @ApiPropertyOptional({ example: '2026-04-16T15:00:00.000Z', nullable: true })
  lastTriggeredAt!: Date | null;

  @ApiProperty({ example: '2026-01-15T10:30:00.000Z' })
  createdAt!: Date;
}

export class WebhookReceiveResponseDto {
  @ApiProperty({ example: 'accepted' })
  status!: string;
}
