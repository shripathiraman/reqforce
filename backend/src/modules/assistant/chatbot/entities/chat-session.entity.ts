import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Chat Session Entity
 *
 * Maps to the `chat_sessions` table (per backend.md Section 6.1).
 * Groups messages into conversations with context persistence.
 */
@Entity('chat_sessions')
export class ChatSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'varchar', length: 255, default: 'New Chat' })
  title!: string;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive!: boolean;

  @Column({ type: 'jsonb', nullable: true, name: 'context_metadata' })
  contextMetadata!: Record<string, any> | null;

  @Column({ type: 'uuid', name: 'tenant_id', default: '00000000-0000-0000-0000-000000000001' })
  tenantId!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
