import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../../../modules/identity/users/entities/user.entity';

/**
 * Token Usage Entity
 *
 * Immutable log of every LLM API call (per backend.md Section 6.1).
 * Used for budget tracking, cost analytics, and audit.
 *
 * No updated_at — rows are never modified after creation.
 */
export enum LlmProvider {
  OPENAI = 'openai',
  GROQ = 'groq',
  TESTLEAF = 'testleaf',
  GEMINI = 'gemini',
  ANTHROPIC = 'anthropic',
}

export enum LlmActionType {
  PARSING = 'parsing',
  GENERATION = 'generation',
  TEST_CASE_EVALUATION = 'test_case_evaluation',
  COVERAGE_ANALYSIS = 'coverage_analysis',
  CHATBOT_QUERY = 'chatbot_query',
  CHATBOT_ACTION = 'chatbot_action',
  CHATBOT_JIRA = 'chatbot_jira',
  REQUIREMENT_SCORING = 'requirement_scoring',
}

export enum LlmCallStatus {
  SUCCESS = 'success',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
}

export enum RelatedEntityType {
  TICKET = 'ticket',
  TEST_CASE = 'test_case',
  CHAT_SESSION = 'chat_session',
}

@Entity('token_usage')
export class TokenUsage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({
    type: 'enum',
    enum: LlmProvider,
  })
  provider!: LlmProvider;

  @Column({ type: 'varchar', length: 100 })
  model!: string;

  @Column({
    type: 'enum',
    enum: LlmActionType,
    name: 'action_type',
  })
  actionType!: LlmActionType;

  @Column({ type: 'int', name: 'input_tokens' })
  inputTokens!: number;

  @Column({ type: 'int', name: 'output_tokens' })
  outputTokens!: number;

  @Column({ type: 'int', name: 'cached_input_tokens', default: 0 })
  cachedInputTokens!: number;

  @Column({ type: 'boolean', name: 'is_cached', default: false })
  isCached!: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 6, name: 'cost_euro' })
  costEuro!: number;

  @Column({ type: 'int', name: 'latency_ms' })
  latencyMs!: number;

  @Column({
    type: 'enum',
    enum: LlmCallStatus,
  })
  status!: LlmCallStatus;

  @Column({
    type: 'enum',
    enum: RelatedEntityType,
    nullable: true,
    name: 'related_entity_type',
  })
  relatedEntityType!: RelatedEntityType | null;

  @Column({ type: 'uuid', nullable: true, name: 'related_entity_id' })
  relatedEntityId!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
