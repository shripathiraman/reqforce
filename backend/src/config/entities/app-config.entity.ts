import {
  Entity,
  Column,
  PrimaryColumn,
  UpdateDateColumn,
  CreateDateColumn,
} from 'typeorm';

/**
 * App Configuration Entity
 *
 * Stores runtime overrides for system settings (LLM models, budget thresholds, etc.)
 */
@Entity('app_configs')
export class AppConfig {
  @PrimaryColumn()
  key!: string;

  @Column({ type: 'jsonb' })
  value: any;

  @Column({ nullable: true })
  description!: string;

  @Column({ nullable: true })
  updatedBy!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
