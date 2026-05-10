import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum TenantPlan {
  STANDARD = 'standard',
  PREMIUM = 'premium',
}

export enum TenantStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  TRIAL = 'trial',
}

@Entity('tenants')
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  slug!: string;

  @Column({
    type: 'enum',
    enum: TenantPlan,
    default: TenantPlan.STANDARD,
  })
  plan!: TenantPlan;

  @Column({
    type: 'enum',
    enum: TenantStatus,
    default: TenantStatus.ACTIVE,
  })
  status!: TenantStatus;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 50.0,
    name: 'monthly_budget',
  })
  monthlyBudget!: number;

  // Non-null only for PREMIUM tenants (isolated DB connection string)
  @Column({ type: 'text', nullable: true, name: 'isolated_db_url' })
  isolatedDbUrl!: string | null;

  @Index()
  @Column({ type: 'uuid', name: 'owner_id' })
  ownerId!: string;

  @Column({ type: 'jsonb', nullable: true, name: 'metadata' })
  metadata!: Record<string, any> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
