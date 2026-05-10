import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Generation Job Entity
 *
 * Maps to the `generation_jobs` table (per backend.md Section 6.1).
 * Tracks BullMQ job lifecycle: queued → processing → completed/failed/cancelled.
 */
export enum GenerationJobStatus {
  QUEUED = 'queued',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('generation_jobs')
export class GenerationJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'ticket_id' })
  ticketId!: string;

  @Index()
  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Index()
  @Column({
    type: 'enum',
    enum: GenerationJobStatus,
    default: GenerationJobStatus.QUEUED,
  })
  status!: GenerationJobStatus;

  @Column({ type: 'jsonb', nullable: true })
  progress!: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true })
  options!: Record<string, any> | null;

  @Column({ type: 'text', nullable: true, name: 'error_message' })
  errorMessage!: string | null;

  @Column({ type: 'int', default: 0, name: 'retry_count' })
  retryCount!: number;

  @Column({ type: 'timestamptz', nullable: true, name: 'started_at' })
  startedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'completed_at' })
  completedAt!: Date | null;

  @Index()
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
