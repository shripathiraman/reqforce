import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Unique } from 'typeorm';

@Entity('project_members')
@Unique(['projectKey', 'userId'])
export class ProjectMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, name: 'project_key' })
  projectKey!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'uuid', name: 'added_by' })
  addedBy!: string;

  @CreateDateColumn({ name: 'added_at' })
  addedAt!: Date;
}
