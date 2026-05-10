import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

/**
 * Export Job Entity
 *
 * Maps to the `export_jobs` table (per backend.md Section 6.1).
 * Tracks export request status and output file path.
 */
export enum ExportFormat {
  CSV = 'csv',
  EXCEL = 'excel',
  PDF = 'pdf',
  ZEPHYR = 'zephyr',
}

export enum ExportJobStatus {
  QUEUED = 'queued',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('export_jobs')
export class ExportJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'enum', enum: ExportFormat })
  format!: ExportFormat;

  @Column({ type: 'enum', enum: ExportJobStatus, default: ExportJobStatus.QUEUED })
  status!: ExportJobStatus;

  @Column({ type: 'jsonb', nullable: true })
  filters!: Record<string, any> | null;

  @Column({ type: 'int', default: 0, name: 'test_case_count' })
  testCaseCount!: number;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'file_path' })
  filePath!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'file_name' })
  fileName!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'export_name' })
  exportName!: string | null;

  @Column({ type: 'bigint', nullable: true, name: 'file_size' })
  fileSize!: number | null;

  @Column({ type: 'text', nullable: true, name: 'error_message' })
  errorMessage!: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'completed_at' })
  completedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
