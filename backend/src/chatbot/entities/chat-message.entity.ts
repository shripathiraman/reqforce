import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

/**
 * Chat Message Entity
 *
 * Maps to the `chat_messages` table (per backend.md Section 6.1).
 * Stores individual messages with role, intent, and tool call metadata.
 */
export enum ChatMessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system',
  TOOL = 'tool',
}

export enum ChatIntent {
  QUERY = 'query',
  ACTION = 'action',
  JIRA = 'jira',
  GENERAL = 'general',
}

@Entity('chat_messages')
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'session_id' })
  sessionId!: string;

  @Column({ type: 'enum', enum: ChatMessageRole })
  role!: ChatMessageRole;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'enum', enum: ChatIntent, nullable: true })
  intent!: ChatIntent | null;

  @Column({ type: 'jsonb', nullable: true, name: 'tool_calls' })
  toolCalls!: Record<string, any>[] | null;

  @Column({ type: 'jsonb', nullable: true, name: 'tool_results' })
  toolResults!: Record<string, any>[] | null;

  @Column({ type: 'int', default: 0, name: 'tokens_used' })
  tokensUsed!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
