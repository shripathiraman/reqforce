import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
  Index,
} from 'typeorm';

/**
 * Test Step Entity
 *
 * Maps to the `test_steps` table (per backend.md Section 6.1).
 * Each test case has multiple ordered steps with action/expected result pairs.
 */
@Entity('test_steps')
export class TestStep {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid', name: 'test_case_id' })
  testCaseId!: string;

  @Column({ type: 'int', name: 'step_number' })
  stepNumber!: number;

  @Column({ type: 'text' })
  action!: string;

  @Column({ type: 'text', name: 'input_data', nullable: true })
  inputData!: string | null;

  @Column({ type: 'text', name: 'expected_result' })
  expectedResult!: string;

  @Column({ type: 'text', nullable: true })
  precondition!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
