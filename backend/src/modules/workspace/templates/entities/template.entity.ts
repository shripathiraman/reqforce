import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type RuleLogicJoin = 'AND' | 'OR';

export interface RuleCondition {
  field: 'title' | 'description' | 'businessValue' | 'acceptanceCriteria' | 'constraints';
  operator: 'equals' | 'contains' | 'greaterThan' | 'lessThan' | 'startsWith' | 'endsWith' | 'isEmpty' | 'isNotEmpty';
  value: string;
}

export interface ScoringRule {
  id: string;
  name: string;
  enabled: boolean;
  // Legacy single condition support
  condition?: RuleCondition;
  // Chained conditions support
  conditions?: RuleCondition[];
  logicJoin?: RuleLogicJoin;
  points: number; // 1-9
}

export interface InstructionTag {
  id: string;
  name: string;
  description: string;
  promptAddition: string; // Text appended to base prompt when tag is selected
}

export type TemplateTier = 'standard' | 'premium';

@Entity('scoring_templates')
@Index(['isBuiltin'])
@Index(['industry'])
export class Template {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'tenant_id' })
  tenantId!: string | null;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'langfuse_prompt_name' })
  langfusePromptName!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'boolean', default: false, name: 'is_builtin' })
  isBuiltin!: boolean;

  // Null means this is a root template; non-null means this template inherits from a parent.
  // Rules and tags from the parent chain are merged at cache-load time.
  @Column({ type: 'uuid', nullable: true, name: 'parent_template_id' })
  parentTemplateId!: string | null;

  // Industry vertical this template targets. Used for filtering and discovery.
  @Column({ type: 'varchar', length: 100, nullable: true })
  industry!: string | null;

  // 'premium' templates require an upgraded workspace tier.
  @Column({ type: 'varchar', length: 50, default: 'standard' })
  tier!: TemplateTier;

  @Column({ type: 'jsonb', name: 'rules' })
  rules!: ScoringRule[];

  @Column({ type: 'text', name: 'llm_prompt_base' })
  llmPromptBase!: string;

  // Array of available instruction tags with their prompt snippets
  @Column({ type: 'jsonb', name: 'llm_instruction_tags' })
  llmInstructionTags!: InstructionTag[];

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy!: string;

  @Column({ type: 'integer', default: 1 })
  version!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
