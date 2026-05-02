import { MigrationInterface, QueryRunner } from "typeorm";

export class AddHybridScoringTables1777658696530 implements MigrationInterface {
    name = 'AddHybridScoringTables1777658696530'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "scoring_config_versions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "config_id" uuid NOT NULL, "config_snapshot" jsonb NOT NULL, "changed_by" uuid NOT NULL, "change_summary" character varying(500), "is_current" boolean NOT NULL DEFAULT false, "can_rollback" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6b33e29db2563203a81f9f6a586" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a7a9c553932522ff2e9b9fde39" ON "scoring_config_versions" ("config_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_9d548fd7efa0cb653cd3ea5217" ON "scoring_config_versions" ("config_id", "is_current") `);
        await queryRunner.query(`CREATE TABLE "project_scoring_configs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "project_id" uuid NOT NULL, "template_id" uuid NOT NULL, "rule_overrides" jsonb, "prompt_override_tags" jsonb, "custom_prompt" text, "threshold_blocker" integer NOT NULL DEFAULT '3', "threshold_refinement" integer NOT NULL DEFAULT '7', "rule_engine_weight" numeric(3,2) NOT NULL DEFAULT '0.5', "llm_adjustment_weight" numeric(3,2) NOT NULL DEFAULT '0.5', "strategy_mapping" jsonb NOT NULL DEFAULT '{"0-3":"MAJOR_REVISION","4-6":"QUICK_FIX","7-9":"READY"}', "llm_model" character varying(100) NOT NULL DEFAULT 'claude-opus-4-6', "llm_max_tokens" integer NOT NULL DEFAULT '1500', "llm_confidence_threshold" integer NOT NULL DEFAULT '70', "is_active" boolean NOT NULL DEFAULT true, "created_by" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_dc63f7c98ef156cb0bf1cafe58e" UNIQUE ("project_id"), CONSTRAINT "CHK_81b3ed02c5c7130afe81d731aa" CHECK ("rule_engine_weight" + "llm_adjustment_weight" = 1.0), CONSTRAINT "PK_21a92178ba3f2636aa78b655531" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_dc63f7c98ef156cb0bf1cafe58" ON "project_scoring_configs" ("project_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_07398a50da38c568a8f6d12352" ON "project_scoring_configs" ("template_id") `);
        await queryRunner.query(`CREATE TABLE "scoring_templates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "description" text, "is_builtin" boolean NOT NULL DEFAULT false, "rules" jsonb NOT NULL, "llm_prompt_base" text NOT NULL, "llm_instruction_tags" jsonb NOT NULL, "created_by" uuid NOT NULL, "version" integer NOT NULL DEFAULT '1', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_78db8960f43b510f0cbf0dd0158" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_abe9cca34db20a12753265a57e" ON "scoring_templates" ("is_builtin") `);
        await queryRunner.query(`ALTER TYPE "public"."audit_logs_action_type_enum" RENAME TO "audit_logs_action_type_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."audit_logs_action_type_enum" AS ENUM('login', 'generate', 'approve', 'reject', 'edit', 'regenerate', 'export', 'config_change', 'user_create', 'user_update', 'parse', 'password_changed', 'integration_connected', 'template_create', 'template_update', 'template_delete', 'scoring_config_update', 'scoring_config_rollback')`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "action_type" TYPE "public"."audit_logs_action_type_enum" USING "action_type"::"text"::"public"."audit_logs_action_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."audit_logs_action_type_enum_old"`);
        await queryRunner.query(`ALTER TYPE "public"."audit_logs_entity_type_enum" RENAME TO "audit_logs_entity_type_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."audit_logs_entity_type_enum" AS ENUM('test_case', 'test_step', 'jira_ticket', 'user', 'settings', 'export', 'template', 'scoring_config')`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "entity_type" TYPE "public"."audit_logs_entity_type_enum" USING "entity_type"::"text"::"public"."audit_logs_entity_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."audit_logs_entity_type_enum_old"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."audit_logs_entity_type_enum_old" AS ENUM('test_case', 'test_step', 'jira_ticket', 'user', 'settings', 'export')`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "entity_type" TYPE "public"."audit_logs_entity_type_enum_old" USING "entity_type"::"text"::"public"."audit_logs_entity_type_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."audit_logs_entity_type_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."audit_logs_entity_type_enum_old" RENAME TO "audit_logs_entity_type_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."audit_logs_action_type_enum_old" AS ENUM('login', 'generate', 'approve', 'reject', 'edit', 'regenerate', 'export', 'config_change', 'user_create', 'user_update', 'parse', 'password_changed', 'integration_connected')`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "action_type" TYPE "public"."audit_logs_action_type_enum_old" USING "action_type"::"text"::"public"."audit_logs_action_type_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."audit_logs_action_type_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."audit_logs_action_type_enum_old" RENAME TO "audit_logs_action_type_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_abe9cca34db20a12753265a57e"`);
        await queryRunner.query(`DROP TABLE "scoring_templates"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_07398a50da38c568a8f6d12352"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dc63f7c98ef156cb0bf1cafe58"`);
        await queryRunner.query(`DROP TABLE "project_scoring_configs"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9d548fd7efa0cb653cd3ea5217"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a7a9c553932522ff2e9b9fde39"`);
        await queryRunner.query(`DROP TABLE "scoring_config_versions"`);
    }

}
