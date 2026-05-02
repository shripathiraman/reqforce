import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCachingColumnsToTokenUsage1777697235365 implements MigrationInterface {
    name = 'AddCachingColumnsToTokenUsage1777697235365'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "token_usage" ADD "cached_input_tokens" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "token_usage" ADD "is_cached" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "project_scoring_configs" ALTER COLUMN "rule_engine_weight" SET DEFAULT '0.5'`);
        await queryRunner.query(`ALTER TABLE "project_scoring_configs" ALTER COLUMN "llm_adjustment_weight" SET DEFAULT '0.5'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "project_scoring_configs" ALTER COLUMN "llm_adjustment_weight" SET DEFAULT 0.5`);
        await queryRunner.query(`ALTER TABLE "project_scoring_configs" ALTER COLUMN "rule_engine_weight" SET DEFAULT 0.5`);
        await queryRunner.query(`ALTER TABLE "token_usage" DROP COLUMN "is_cached"`);
        await queryRunner.query(`ALTER TABLE "token_usage" DROP COLUMN "cached_input_tokens"`);
    }

}
