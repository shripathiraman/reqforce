import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  Check,
} from 'typeorm';
import { ScoringRule } from '../../../workspace/templates/entities/template.entity';

export interface StrategyMapping {
  [scoreRange: string]: 'MAJOR_REVISION' | 'QUICK_FIX' | 'READY';
}

const DEFAULT_STRATEGY_MAPPING: StrategyMapping = {
  '0-3': 'MAJOR_REVISION',
  '4-6': 'QUICK_FIX',
  '7-9': 'READY',
};

@Entity('project_scoring_configs')
@Unique(['projectId']) // One active config per project
@Check(`"rule_engine_weight" + "llm_adjustment_weight" = 1.0`)
export class ProjectScoringConfig {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'tenant_id' })
  tenantId!: string | null;

  @Index()
  @Column({ type: 'uuid', name: 'project_id' })
  projectId!: string;

  @Index()
  @Column({ type: 'uuid', name: 'template_id' })
  templateId!: string;

  // Only the rules that differ from the template — null means fully inherited
  @Column({ type: 'jsonb', nullable: true, name: 'rule_overrides' })
  ruleOverrides!: ScoringRule[] | null;

  // IDs of selected instruction tags — null means use template defaults
  @Column({ type: 'jsonb', nullable: true, name: 'prompt_override_tags' })
  promptOverrideTags!: string[] | null;

  // Full custom prompt text if the user edited the generated prompt directly
  @Column({ type: 'text', nullable: true, name: 'custom_prompt' })
  customPrompt!: string | null;

  // Score <= thresholdBlocker → BLOCKER
  @Column({ type: 'integer', default: 3, name: 'threshold_blocker' })
  thresholdBlocker!: number;

  // thresholdBlocker < score <= thresholdRefinement → REFINEMENT; above → READY
  @Column({ type: 'integer', default: 7, name: 'threshold_refinement' })
  thresholdRefinement!: number;

  @Column({
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 0.5,
    name: 'rule_engine_weight',
  })
  ruleEngineWeight!: number;

  @Column({
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 0.5,
    name: 'llm_adjustment_weight',
  })
  llmAdjustmentWeight!: number;

  @Column({
    type: 'jsonb',
    default: DEFAULT_STRATEGY_MAPPING,
    name: 'strategy_mapping',
  })
  strategyMapping!: StrategyMapping;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    default: null,
    name: 'llm_model',
  })
  llmModel!: string | null;

  @Column({ type: 'integer', default: 1500, name: 'llm_max_tokens' })
  llmMaxTokens!: number;

  // Only apply LLM adjustment when its confidence meets this threshold (0-100)
  @Column({ type: 'integer', default: 70, name: 'llm_confidence_threshold' })
  llmConfidenceThreshold!: number;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive!: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
