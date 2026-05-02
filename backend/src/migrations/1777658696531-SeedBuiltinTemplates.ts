import { MigrationInterface, QueryRunner } from 'typeorm';

const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000001';

const BASE_PROMPT = `You are a Senior QA Analyst validating a requirement quality score.

Your task:
1. Review the RULE ENGINE score (0-9) produced by deterministic rules.
2. Validate whether the score is fair given the story's context.
3. Adjust if needed (e.g., if rules are too harsh or lenient for this specific domain).
4. Produce ONLY valid JSON output.

You MUST respond with ONLY valid JSON, no markdown, no backticks, no preamble.

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "string explaining any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1", "constraint 2"]
  }
}

Rules:
- adjustment must be -1, 0, or +1 only
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score is 8-9
- confidence is 0-100 reflecting how certain you are of the final score`;

const COMMON_TAGS = JSON.stringify([
  {
    id: 'strict',
    name: 'Strict',
    description: 'Apply strict standards. Do not excuse missing acceptance criteria or vague business value.',
    promptAddition: 'Apply strict QA standards. Any missing acceptance criteria, vague business value, or absent constraints should reduce the score significantly.',
  },
  {
    id: 'lenient',
    name: 'Lenient',
    description: 'Be forgiving of minor gaps in less critical requirements.',
    promptAddition: 'Be lenient with minor quality gaps. Focus only on critical missing elements that would genuinely block development.',
  },
  {
    id: 'security-focused',
    name: 'Security-Focused',
    description: 'Prioritize security-related aspects and flag missing security considerations.',
    promptAddition: 'Prioritize security considerations. If the requirement involves user data, authentication, or external integrations, flag any missing security acceptance criteria.',
  },
  {
    id: 'performance-focused',
    name: 'Performance-Focused',
    description: 'Prioritize performance requirements and measurable performance criteria.',
    promptAddition: 'Prioritize performance requirements. If no measurable performance targets (latency, throughput, response time) are specified, reduce the score accordingly.',
  },
]);

const TEMPLATES = [
  {
    id: 'aaaaaaaa-bbbb-0000-0000-000000000001',
    name: 'Business Value',
    description: 'Balanced template measuring business value clarity, acceptance criteria completeness, and constraint definition. Suitable for most product feature stories.',
    rules: JSON.stringify([
      { id: 'bv-r1', name: 'Has Acceptance Criteria', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '0' }, points: 2 },
      { id: 'bv-r2', name: 'Detailed Acceptance Criteria (3+)', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '2' }, points: 2 },
      { id: 'bv-r3', name: 'Business Value Statement', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: 'value' }, points: 1 },
      { id: 'bv-r4', name: 'Has Constraints', enabled: true, condition: { field: 'constraints', operator: 'greaterThan', value: '0' }, points: 2 },
      { id: 'bv-r5', name: 'Multi-Word Title', enabled: true, condition: { field: 'title', operator: 'contains', value: ' ' }, points: 1 },
      { id: 'bv-r6', name: 'Revenue or ROI Mention', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: 'revenue' }, points: 1 },
    ]),
    llmPromptBase: BASE_PROMPT,
    llmInstructionTags: COMMON_TAGS,
  },
  {
    id: 'aaaaaaaa-bbbb-0000-0000-000000000002',
    name: 'Security-Focused',
    description: 'Emphasises security, authentication, and compliance aspects of requirements. Suitable for security-critical features involving user data, auth flows, or external integrations.',
    rules: JSON.stringify([
      { id: 'sec-r1', name: 'Has Acceptance Criteria', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '0' }, points: 2 },
      { id: 'sec-r2', name: 'Detailed Acceptance Criteria (3+)', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '2' }, points: 2 },
      { id: 'sec-r3', name: 'Security Context Present', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: 'secure' }, points: 2 },
      { id: 'sec-r4', name: 'Auth or Permission Mention', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: 'auth' }, points: 1 },
      { id: 'sec-r5', name: 'Has Constraints', enabled: true, condition: { field: 'constraints', operator: 'greaterThan', value: '0' }, points: 2 },
    ]),
    llmPromptBase: BASE_PROMPT,
    llmInstructionTags: COMMON_TAGS,
  },
  {
    id: 'aaaaaaaa-bbbb-0000-0000-000000000003',
    name: 'Performance',
    description: 'Rewards requirements that specify measurable performance targets. Suitable for latency-sensitive features, high-throughput services, or SLA-bound requirements.',
    rules: JSON.stringify([
      { id: 'perf-r1', name: 'Has Acceptance Criteria', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '0' }, points: 2 },
      { id: 'perf-r2', name: 'Detailed Acceptance Criteria (3+)', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '2' }, points: 2 },
      { id: 'perf-r3', name: 'Performance Context', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: 'performance' }, points: 2 },
      { id: 'perf-r4', name: 'Latency or Speed Mention', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: 'latency' }, points: 1 },
      { id: 'perf-r5', name: 'Has Constraints', enabled: true, condition: { field: 'constraints', operator: 'greaterThan', value: '0' }, points: 2 },
    ]),
    llmPromptBase: BASE_PROMPT,
    llmInstructionTags: COMMON_TAGS,
  },
  {
    id: 'aaaaaaaa-bbbb-0000-0000-000000000004',
    name: 'Minimal',
    description: 'Lightweight quality gate checking only the absolute basics: presence of acceptance criteria, a meaningful title, and a non-empty description. Suitable for early-stage or exploratory tickets.',
    rules: JSON.stringify([
      { id: 'min-r1', name: 'Has Acceptance Criteria', enabled: true, condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '0' }, points: 4 },
      { id: 'min-r2', name: 'Multi-Word Title', enabled: true, condition: { field: 'title', operator: 'contains', value: ' ' }, points: 2 },
      { id: 'min-r3', name: 'Non-Empty Description', enabled: true, condition: { field: 'businessValue', operator: 'contains', value: ' ' }, points: 3 },
    ]),
    llmPromptBase: BASE_PROMPT,
    llmInstructionTags: COMMON_TAGS,
  },
];

export class SeedBuiltinTemplates1777658696531 implements MigrationInterface {
  name = 'SeedBuiltinTemplates1777658696531';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const t of TEMPLATES) {
      // Skip if already seeded (idempotent)
      const existing = await queryRunner.query(
        `SELECT id FROM scoring_templates WHERE id = $1`,
        [t.id],
      );
      if (existing.length > 0) continue;

      await queryRunner.query(
        `INSERT INTO scoring_templates
          (id, name, description, is_builtin, rules, llm_prompt_base, llm_instruction_tags, created_by, version, created_at, updated_at)
         VALUES ($1, $2, $3, true, $4::jsonb, $5, $6::jsonb, $7::uuid, 1, NOW(), NOW())`,
        [t.id, t.name, t.description, t.rules, t.llmPromptBase, t.llmInstructionTags, SYSTEM_USER_ID],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const ids = TEMPLATES.map(t => `'${t.id}'`).join(', ');
    await queryRunner.query(`DELETE FROM scoring_templates WHERE id IN (${ids})`);
  }
}
