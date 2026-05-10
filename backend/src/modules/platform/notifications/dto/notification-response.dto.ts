import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationType } from '../entities/notification.entity';

export class NotificationResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  userId!: string;

  @ApiProperty({ enum: NotificationType, example: NotificationType.GENERATION_COMPLETE })
  type!: NotificationType;

  @ApiProperty({ example: 'Generation Complete' })
  title!: string;

  @ApiProperty({ example: 'Test cases for PROJ-123 have been generated successfully.' })
  message!: string;

  @ApiPropertyOptional({
    example: { ticketKey: 'PROJ-123', jobId: '550e8400...' },
    nullable: true,
  })
  metadata!: Record<string, any> | null;

  @ApiProperty({ example: false })
  isRead!: boolean;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;

  @ApiPropertyOptional({ example: '2026-04-16T16:00:00.000Z', nullable: true })
  readAt!: Date | null;
}

export class PaginatedNotificationsResponseDto {
  @ApiProperty({ type: [NotificationResponseDto] })
  data!: NotificationResponseDto[];

  @ApiProperty({
    example: { page: 1, pageSize: 20, total: 35, totalPages: 2 },
  })
  pagination!: { page: number; pageSize: number; total: number; totalPages: number };
}

export class MarkAllReadResponseDto {
  @ApiProperty({ example: 12, description: 'Number of notifications marked as read' })
  updated!: number;
}

export class UnreadCountResponseDto {
  @ApiProperty({ example: 5 })
  count!: number;
}
