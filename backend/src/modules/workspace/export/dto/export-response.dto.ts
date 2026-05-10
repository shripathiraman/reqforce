import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExportFormat, ExportJobStatus } from '../entities/export-job.entity';

export class ExportJobResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  userId!: string;

  @ApiProperty({ enum: ExportFormat, example: ExportFormat.CSV })
  format!: ExportFormat;

  @ApiProperty({ enum: ExportJobStatus, example: ExportJobStatus.COMPLETED })
  status!: ExportJobStatus;

  @ApiPropertyOptional({
    example: { status: 'approved', module: 'Authentication' },
    nullable: true,
    description: 'Filters applied when creating the export',
  })
  filters!: Record<string, any> | null;

  @ApiProperty({ example: 42, description: 'Number of test cases in the export' })
  testCaseCount!: number;

  @ApiPropertyOptional({ example: 'test-cases-2026-04-16.csv', nullable: true })
  fileName!: string | null;

  @ApiPropertyOptional({ example: 'Sprint 14 – Billing Module', nullable: true, description: 'Human-readable export name' })
  exportName!: string | null;

  @ApiPropertyOptional({ example: 45000, nullable: true, description: 'File size in bytes' })
  fileSize!: number | null;

  @ApiPropertyOptional({ example: 'Format not supported', nullable: true })
  errorMessage!: string | null;

  @ApiPropertyOptional({ example: '2026-04-16T15:05:00.000Z', nullable: true })
  completedAt!: Date | null;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;
}

export class PaginatedExportsResponseDto {
  @ApiProperty({ type: [ExportJobResponseDto] })
  data!: ExportJobResponseDto[];

  @ApiProperty({
    example: { page: 1, pageSize: 20, total: 8, totalPages: 1 },
  })
  pagination!: { page: number; pageSize: number; total: number; totalPages: number };
}
