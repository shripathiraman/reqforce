import { MigrationInterface, QueryRunner } from 'typeorm';
import { LLM_FACTORY_DEFAULTS } from '../settings/llm-defaults.constants';

export class SeedDefaultLlmSettings1777697235366 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const existing = await queryRunner.query(
      `SELECT key FROM app_configs WHERE key = 'llm_settings'`,
    );
    if (existing.length > 0) return;

    await queryRunner.query(
      `INSERT INTO app_configs (key, value, description, "updatedBy", "createdAt", "updatedAt")
       VALUES ('llm_settings', $1::jsonb, 'Default LLM provider and orchestration settings', 'system-migration', NOW(), NOW())`,
      [JSON.stringify(LLM_FACTORY_DEFAULTS)],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM app_configs WHERE key = 'llm_settings'`);
  }
}
