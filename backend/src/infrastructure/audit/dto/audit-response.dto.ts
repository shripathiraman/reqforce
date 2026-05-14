import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AuditActionType, AuditEntityType } from '../entities/audit-log.entity';

export class AuditLogResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  userId!: string;

  @ApiProperty({ example: 'admin', enum: ['admin', 'qa_lead', 'qa_tester', 'viewer'] })
  userRole!: string;

  @ApiProperty({ enum: AuditActionType, example: AuditActionType.CONFIG_CHANGE })
  actionType!: AuditActionType;

  @ApiProperty({ enum: AuditEntityType, example: AuditEntityType.SETTINGS })
  entityType!: AuditEntityType;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440002', nullable: true })
  entityId!: string | null;

  @ApiPropertyOptional({
    example: { provider: 'openai', model: 'gpt-4o' },
    nullable: true,
    description: 'State of the entity before the action',
  })
  beforeSnapshot!: Record<string, any> | null;

  @ApiPropertyOptional({
    example: { provider: 'groq', model: 'llama-3.3-70b' },
    nullable: true,
    description: 'State of the entity after the action',
  })
  afterSnapshot!: Record<string, any> | null;

  @ApiPropertyOptional({ example: '192.168.1.100', nullable: true })
  ipAddress!: string | null;

  @ApiPropertyOptional({ example: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', nullable: true })
  userAgent!: string | null;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;
}

export class AuditPaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 523 })
  total!: number;

  @ApiProperty({ example: 27 })
  totalPages!: number;
}

export class PaginatedAuditLogsResponseDto {
  @ApiProperty({ type: [AuditLogResponseDto] })
  data!: AuditLogResponseDto[];

  @ApiProperty({ type: AuditPaginationMetaDto })
  pagination!: AuditPaginationMetaDto;
}

export class AuditStatsResponseDto {
  @ApiProperty({ example: 1523, description: 'Total number of audit log entries' })
  totalLogs!: number;

  @ApiProperty({ example: 47, description: 'Number of actions recorded today' })
  todayActivity!: number;

  @ApiProperty({ example: 5, description: 'Number of configuration changes made today' })
  configChangesToday!: number;

  @ApiProperty({ example: 12, description: 'Number of distinct users who triggered actions' })
  uniqueUsers!: number;

  @ApiProperty({ type: [String], example: ['new', 'edit'], description: 'List of action types available in this context' })
  availableActions!: string[];

  @ApiProperty({ type: [String], example: ['admin', 'viewer'], description: 'List of user roles available in this context' })
  availableRoles!: string[];

  @ApiProperty({ type: [String], example: ['test_case', 'user'], description: 'List of entity types available in this context' })
  availableEntityTypes!: string[];
}
