import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEvaluationActionTypes1745000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // requirement_scoring may be missing if the DB was created before it was added to the entity
    await queryRunner.query(
      `ALTER TYPE "token_usage_action_type_enum" ADD VALUE IF NOT EXISTS 'requirement_scoring'`,
    );
    await queryRunner.query(
      `ALTER TYPE "token_usage_action_type_enum" ADD VALUE IF NOT EXISTS 'test_case_evaluation'`,
    );
    await queryRunner.query(
      `ALTER TYPE "token_usage_action_type_enum" ADD VALUE IF NOT EXISTS 'coverage_analysis'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL does not support removing enum values directly.
    // To roll back, recreate the type without the new values.
    await queryRunner.query(`
      ALTER TABLE token_usage
        ALTER COLUMN action_type TYPE varchar(50)
        USING action_type::text;
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "token_usage_action_type_enum"`);
    await queryRunner.query(`
      CREATE TYPE "token_usage_action_type_enum" AS ENUM (
        'parsing', 'generation', 'chatbot_query', 'chatbot_action', 'chatbot_jira', 'requirement_scoring'
      )
    `);
    await queryRunner.query(`
      ALTER TABLE token_usage
        ALTER COLUMN action_type TYPE "token_usage_action_type_enum"
        USING action_type::"token_usage_action_type_enum";
    `);
  }
}
