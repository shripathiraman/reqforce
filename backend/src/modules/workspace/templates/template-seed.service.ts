import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Template, ScoringRule, InstructionTag } from './entities/template.entity';

// Stable system user sentinel — no real user owns built-in templates
const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';

// ─── Generic Base ─────────────────────────────────────────────────────────────

const GENERIC_BASE_RULES: ScoringRule[] = [
  {
    id: 'rule-generic-user-story-format',
    name: 'User Story Format',
    enabled: true,
    condition: { field: 'title', operator: 'contains', value: 'As a' },
    points: 1,
  },
  {
    id: 'rule-generic-business-value-quantified',
    name: 'Quantified Business Value',
    enabled: true,
    condition: { field: 'businessValue', operator: 'contains', value: '%' },
    points: 2,
  },
  {
    id: 'rule-generic-ac-minimum',
    name: 'Acceptance Criteria Present',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '0' },
    points: 2,
  },
  {
    id: 'rule-generic-ac-sufficient',
    name: 'Sufficient Acceptance Criteria (3+)',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'greaterThan', value: '2' },
    points: 1,
  },
  {
    id: 'rule-generic-constraints-defined',
    name: 'Non-Functional Constraints Defined',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'performance' },
    points: 1,
  },
  {
    id: 'rule-generic-negative-scenario',
    name: 'Negative Scenario Covered',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'should not' },
    points: 1,
  },
  {
    id: 'rule-generic-so-that-present',
    name: 'Goal Statement (so that)',
    enabled: true,
    condition: { field: 'title', operator: 'contains', value: 'so that' },
    points: 1,
  },
];

const GENERIC_BASE_TAGS: InstructionTag[] = [
  {
    id: 'tag-generic-strict',
    name: 'Strict Mode',
    description: 'Apply stricter scoring — penalise vague acceptance criteria and missing constraints',
    promptAddition: 'Apply strict evaluation: if any acceptance criterion is vague or unmeasurable, reduce the score by 1. If non-functional constraints are absent, reduce by 1.',
  },
  {
    id: 'tag-generic-lenient',
    name: 'Lenient Mode',
    description: 'Reward intent — partial compliance still earns partial credit',
    promptAddition: 'Apply lenient evaluation: reward stories that demonstrate clear intent even if some structural elements are missing. A well-articulated business value can compensate for fewer acceptance criteria.',
  },
  {
    id: 'tag-generic-security',
    name: 'Security-Focused',
    description: 'Require explicit security and auth constraints in every story',
    promptAddition: 'Security evaluation: deduct 1 point if the story has no authentication, authorization, or data-protection constraints. Stories touching user data must explicitly address access control.',
  },
  {
    id: 'tag-generic-performance',
    name: 'Performance-Focused',
    description: 'Require measurable performance SLAs',
    promptAddition: 'Performance evaluation: deduct 1 point if the story lacks measurable performance targets (response time in ms/s, throughput, SLA %). Vague terms like "fast" or "responsive" are insufficient.',
  },
];

const GENERIC_BASE_PROMPT = `You are a Senior QA Analyst validating a user story against its rule engine score.

Your task:
1. Review the RULE ENGINE score (0-9) produced by deterministic rules.
2. Validate whether the score is fair given the story's intent, context, and completeness.
3. Adjust if the rules were too harsh or too lenient for this specific story.
4. Provide concrete, actionable improvement suggestions.

Rules:
- adjustment must be exactly -1, 0, or +1
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score >= 8
- confidence is 0-100 reflecting your certainty in the final score
- Respond ONLY with valid JSON — no markdown, no code blocks, no preamble

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "explanation of any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1"]
  }
}`;

// ─── Financial Services ────────────────────────────────────────────────────────

const FINANCIAL_SERVICES_RULES: ScoringRule[] = [
  {
    id: 'rule-finserv-compliance-keyword',
    name: 'Compliance Reference',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'compliance' },
    points: 1,
  },
  {
    id: 'rule-finserv-transaction-integrity',
    name: 'Transaction Integrity Constraint',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'idempoten' },
    points: 1,
  },
  {
    id: 'rule-finserv-audit-trail',
    name: 'Audit Trail Requirement',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'audit' },
    points: 1,
  },
  {
    id: 'rule-finserv-error-handling',
    name: 'Financial Error Handling',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'rollback' },
    points: 1,
  },
];

const FINANCIAL_SERVICES_TAGS: InstructionTag[] = [
  {
    id: 'tag-finserv-pci-dss',
    name: 'PCI-DSS Compliance',
    description: 'Enforce PCI-DSS card data and transaction security requirements',
    promptAddition: 'PCI-DSS evaluation: deduct 1 point if the story involves payment data but lacks explicit card-data-protection, tokenisation, or encryption constraints. Stories handling PANs, CVVs, or bank account numbers must reference PCI-DSS requirements.',
  },
  {
    id: 'tag-finserv-gdpr',
    name: 'GDPR Compliance',
    description: 'Enforce GDPR data subject rights and consent requirements',
    promptAddition: 'GDPR evaluation: deduct 1 point if the story processes EU personal financial data but lacks explicit lawful basis, data minimisation, or right-to-erasure handling. Consent or legitimate-interest justification must be explicit.',
  },
  {
    id: 'tag-finserv-sox',
    name: 'SOX / Financial Reporting',
    description: 'Enforce Sarbanes-Oxley audit and internal control requirements',
    promptAddition: 'SOX evaluation: deduct 1 point if the story affects financial reporting or ledger systems but lacks immutable audit log requirements, segregation-of-duties constraints, or reconciliation acceptance criteria.',
  },
  {
    id: 'tag-finserv-idempotency',
    name: 'Transaction Idempotency',
    description: 'Require idempotency keys and duplicate-payment guards',
    promptAddition: 'Idempotency evaluation: deduct 1 point if the story involves financial transactions (payments, transfers, refunds) but does not require idempotency keys, duplicate detection, or exactly-once processing guarantees.',
  },
];

const FINANCIAL_SERVICES_PROMPT = `You are a Senior QA Analyst specialising in Financial Services software validation.

Domain context: Stories in this domain must satisfy regulatory obligations (GDPR, PCI-DSS, SOX) and operational resilience standards (idempotency, audit trails, disaster recovery). A high-scoring story in this domain demonstrates compliance awareness, transaction integrity, and measurable SLAs.

Your task:
1. Review the RULE ENGINE score (0-9).
2. Validate fairness against financial-services-specific expectations — compliance clauses, audit trail ACs, error-handling for failed transactions, and data-protection constraints are mandatory, not optional.
3. Adjust by -1, 0, or +1 based on domain fit.
4. Provide improvements specific to financial services quality standards.

Rules:
- adjustment must be exactly -1, 0, or +1
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score >= 8
- confidence is 0-100
- Respond ONLY with valid JSON — no markdown, no code blocks

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "explanation of any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1"]
  }
}`;

// ─── Healthcare / HIPAA ────────────────────────────────────────────────────────

const HEALTHCARE_RULES: ScoringRule[] = [
  {
    id: 'rule-health-phi-protection',
    name: 'PHI Protection Constraint',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'PHI' },
    points: 2,
  },
  {
    id: 'rule-health-authorization',
    name: 'Role-Based Access Constraint',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'authorization' },
    points: 1,
  },
  {
    id: 'rule-health-audit-log',
    name: 'Audit Log Acceptance Criteria',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'audit log' },
    points: 1,
  },
  {
    id: 'rule-health-encryption',
    name: 'Data Encryption Constraint',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'encrypt' },
    points: 1,
  },
];

const HEALTHCARE_TAGS: InstructionTag[] = [
  {
    id: 'tag-health-hipaa',
    name: 'HIPAA Compliance',
    description: 'Enforce HIPAA PHI handling, minimum-necessary, and audit requirements',
    promptAddition: 'HIPAA evaluation: deduct 1 point if the story involves patient data but lacks minimum-necessary access constraints, PHI encryption at rest/in-transit, or audit-log acceptance criteria. "HIPAA compliant" without specifics is insufficient — require explicit controls.',
  },
  {
    id: 'tag-health-hl7-fhir',
    name: 'HL7 / FHIR Interoperability',
    description: 'Require FHIR resource references and HL7 message format constraints',
    promptAddition: 'Interoperability evaluation: deduct 1 point if the story involves clinical data exchange but does not reference FHIR resource types (Patient, Observation, DiagnosticReport) or HL7 message segments. Integration stories must specify the exact data standard.',
  },
  {
    id: 'tag-health-break-glass',
    name: 'Break-Glass Access',
    description: 'Require emergency-access override procedure in emergency-use stories',
    promptAddition: 'Break-glass evaluation: for emergency scenarios, deduct 1 point if the story does not define an emergency-access override procedure with mandatory post-access audit notification.',
  },
];

const HEALTHCARE_PROMPT = `You are a Senior QA Analyst specialising in Healthcare IT and regulatory compliance (HIPAA, HL7, FHIR).

Domain context: Stories in this domain handle Protected Health Information (PHI). Every story touching patient data must demonstrate: access control via role-based authorisation, PHI encryption, audit logging for all access, and minimum-necessary data exposure. Failure to address these is a critical gap regardless of business-value clarity.

Your task:
1. Review the RULE ENGINE score (0-9).
2. Evaluate against healthcare-specific standards — missing PHI protection, absent audit-log ACs, or vague authorisation constraints should lower the score.
3. Adjust by -1, 0, or +1.
4. Provide HIPAA-aware improvement suggestions.

Rules:
- adjustment must be exactly -1, 0, or +1
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score >= 8
- confidence is 0-100
- Respond ONLY with valid JSON — no markdown, no code blocks

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "explanation of any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1"]
  }
}`;

// ─── Gaming ───────────────────────────────────────────────────────────────────

const GAMING_RULES: ScoringRule[] = [
  {
    id: 'rule-gaming-frame-rate',
    name: 'Frame Rate Target',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'fps' },
    points: 1,
  },
  {
    id: 'rule-gaming-input-latency',
    name: 'Input Latency Constraint',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'latency' },
    points: 1,
  },
  {
    id: 'rule-gaming-edge-scenario',
    name: 'Edge / Boundary Scenario',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'edge' },
    points: 1,
  },
  {
    id: 'rule-gaming-platform-target',
    name: 'Platform Target Defined',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'platform' },
    points: 1,
  },
];

const GAMING_TAGS: InstructionTag[] = [
  {
    id: 'tag-gaming-performance',
    name: 'Performance & Frame Rate',
    description: 'Require frame rate targets, input latency budgets, and memory constraints',
    promptAddition: 'Performance evaluation: deduct 1 point if the story lacks measurable performance targets. For UI/gameplay features: frame rate (e.g., 60fps on target hardware), input-to-response latency (< 16ms), and memory budget must be explicit.',
  },
  {
    id: 'tag-gaming-accessibility',
    name: 'Game Accessibility',
    description: 'Require WCAG/game accessibility considerations for UI stories',
    promptAddition: 'Accessibility evaluation: for UI stories, deduct 1 point if there are no colourblind-mode, subtitle, or controller-remapping considerations. Reference Game Accessibility Guidelines (GAG) where applicable.',
  },
  {
    id: 'tag-gaming-anti-cheat',
    name: 'Anti-Cheat & Fairness',
    description: 'Require anti-cheat and server-authoritative validation in competitive features',
    promptAddition: 'Anti-cheat evaluation: for multiplayer or competitive gameplay stories, deduct 1 point if server-side validation, rate limiting, or anti-cheat integration (e.g., EAC, BattlEye) is not referenced.',
  },
];

const GAMING_PROMPT = `You are a Senior QA Analyst specialising in video game development quality.

Domain context: Gaming stories are judged on playability, performance, and player experience. Technical constraints such as target frame rate, input latency, physics accuracy, and platform-specific limitations are first-class requirements — not afterthoughts. Stories that omit these cannot be properly tested.

Your task:
1. Review the RULE ENGINE score (0-9).
2. Evaluate against gaming-specific standards — absent frame-rate targets, undefined platform scope, or no edge-case scenarios should lower the score.
3. Adjust by -1, 0, or +1.
4. Provide game-QA-aware improvement suggestions.

Rules:
- adjustment must be exactly -1, 0, or +1
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score >= 8
- confidence is 0-100
- Respond ONLY with valid JSON — no markdown, no code blocks

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "explanation of any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1"]
  }
}`;

// ─── E-commerce ────────────────────────────────────────────────────────────────

const ECOMMERCE_RULES: ScoringRule[] = [
  {
    id: 'rule-ecom-checkout-step',
    name: 'Checkout Step Reference',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'checkout' },
    points: 1,
  },
  {
    id: 'rule-ecom-payment-handling',
    name: 'Payment Failure Handling',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'payment fail' },
    points: 1,
  },
  {
    id: 'rule-ecom-inventory-consistency',
    name: 'Inventory Consistency',
    enabled: true,
    condition: { field: 'acceptanceCriteria', operator: 'contains', value: 'inventory' },
    points: 1,
  },
  {
    id: 'rule-ecom-mobile-responsive',
    name: 'Mobile Responsiveness Constraint',
    enabled: true,
    condition: { field: 'constraints', operator: 'contains', value: 'mobile' },
    points: 1,
  },
];

const ECOMMERCE_TAGS: InstructionTag[] = [
  {
    id: 'tag-ecom-pci-dss-lite',
    name: 'PCI-DSS Lite (Card Not Present)',
    description: 'Enforce basic card-not-present security for checkout stories',
    promptAddition: 'PCI-DSS lite evaluation: for payment stories, deduct 1 point if the story lacks tokenisation, 3DS2 authentication, or CVV non-persistence constraints. Raw card data must never be stored.',
  },
  {
    id: 'tag-ecom-regression',
    name: 'Regression Safety Net',
    description: 'Require regression ACs for stories near checkout or cart',
    promptAddition: 'Regression evaluation: for stories that modify cart, checkout, or payment flows, deduct 1 point if there are no regression acceptance criteria ensuring existing happy-path flows remain unbroken.',
  },
  {
    id: 'tag-ecom-peak-load',
    name: 'Peak Load / Flash Sale',
    description: 'Require load-tolerance constraints for high-traffic scenarios',
    promptAddition: 'Peak load evaluation: for product listing, cart, or checkout stories, deduct 1 point if there are no constraints on concurrency or response time under peak load (e.g., Black Friday, flash sales). Specify expected concurrent users and acceptable p95 latency.',
  },
];

const ECOMMERCE_PROMPT = `You are a Senior QA Analyst specialising in e-commerce platform quality.

Domain context: E-commerce stories must address the full purchase funnel — discovery, cart, checkout, payment, fulfilment, and returns. Payment reliability, inventory consistency, and mobile-first experience are non-negotiable. Stories that touch checkout or payment must handle failure paths explicitly.

Your task:
1. Review the RULE ENGINE score (0-9).
2. Evaluate against e-commerce standards — missing payment-failure ACs, absent inventory-consistency checks, or no mobile constraints should lower the score.
3. Adjust by -1, 0, or +1.
4. Provide e-commerce-specific improvement suggestions.

Rules:
- adjustment must be exactly -1, 0, or +1
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score >= 8
- confidence is 0-100
- Respond ONLY with valid JSON — no markdown, no code blocks

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "explanation of any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1"]
  }
}`;

// ─── Seed definitions ─────────────────────────────────────────────────────────

interface TemplateSeed {
  name: string;
  description: string;
  industry: string;
  tier: 'standard' | 'premium';
  parentName: string | null; // resolved to parentTemplateId before insert
  rules: ScoringRule[];
  llmPromptBase: string;
  llmInstructionTags: InstructionTag[];
}

const SEEDS: TemplateSeed[] = [
  {
    name: 'Generic Base',
    description: 'Foundation template for all verticals. Provides user-story format, business-value, and acceptance-criteria scoring. Suitable for any software project.',
    industry: 'generic',
    tier: 'standard',
    parentName: null,
    rules: GENERIC_BASE_RULES,
    llmPromptBase: GENERIC_BASE_PROMPT,
    llmInstructionTags: GENERIC_BASE_TAGS,
  },
  {
    name: 'Financial Services',
    description: 'Compliance-grade template for banking, payments, and capital-markets systems. Inherits Generic Base and adds PCI-DSS, GDPR, SOX, and idempotency enforcement.',
    industry: 'financial_services',
    tier: 'premium',
    parentName: 'Generic Base',
    rules: FINANCIAL_SERVICES_RULES,
    llmPromptBase: FINANCIAL_SERVICES_PROMPT,
    llmInstructionTags: FINANCIAL_SERVICES_TAGS,
  },
  {
    name: 'Healthcare / HIPAA',
    description: 'Compliance-grade template for EHR, telehealth, and clinical systems. Enforces PHI protection, HIPAA audit-log requirements, and HL7/FHIR interoperability.',
    industry: 'healthcare',
    tier: 'premium',
    parentName: 'Generic Base',
    rules: HEALTHCARE_RULES,
    llmPromptBase: HEALTHCARE_PROMPT,
    llmInstructionTags: HEALTHCARE_TAGS,
  },
  {
    name: 'Gaming',
    description: 'Performance and player-experience template for video game development. Enforces frame-rate targets, input latency budgets, anti-cheat, and accessibility standards.',
    industry: 'gaming',
    tier: 'standard',
    parentName: 'Generic Base',
    rules: GAMING_RULES,
    llmPromptBase: GAMING_PROMPT,
    llmInstructionTags: GAMING_TAGS,
  },
  {
    name: 'E-commerce',
    description: 'Purchase-funnel template for retail and marketplace platforms. Covers checkout reliability, payment-failure handling, inventory consistency, and peak-load tolerance.',
    industry: 'ecommerce',
    tier: 'standard',
    parentName: 'Generic Base',
    rules: ECOMMERCE_RULES,
    llmPromptBase: ECOMMERCE_PROMPT,
    llmInstructionTags: ECOMMERCE_TAGS,
  },
];

@Injectable()
export class TemplateSeedService implements OnModuleInit {
  private readonly logger = new Logger(TemplateSeedService.name);

  constructor(
    @InjectRepository(Template)
    private readonly templateRepository: Repository<Template>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seed();
  }

  private async seed(): Promise<void> {
    // Build a name → id map of already-seeded built-in templates for parent resolution
    const existing = await this.templateRepository.find({ where: { isBuiltin: true } });
    const existingByName = new Map(existing.map(t => [t.name, t]));

    let created = 0;

    for (const seed of SEEDS) {
      if (existingByName.has(seed.name)) {
        continue; // already seeded — do not overwrite
      }

      const parentTemplateId = seed.parentName
        ? (existingByName.get(seed.parentName)?.id ?? null)
        : null;

      const template = this.templateRepository.create({
        name: seed.name,
        description: seed.description,
        industry: seed.industry,
        tier: seed.tier,
        parentTemplateId,
        isBuiltin: true,
        rules: seed.rules,
        llmPromptBase: seed.llmPromptBase,
        llmInstructionTags: seed.llmInstructionTags,
        createdBy: SYSTEM_USER_ID,
        version: 1,
      });

      const saved = await this.templateRepository.save(template);
      // Make the saved template available as a parent for subsequent seeds
      existingByName.set(saved.name, saved);
      created++;
      this.logger.log(`Seeded built-in template: "${seed.name}" (${seed.tier}, ${seed.industry})`);
    }

    if (created === 0) {
      this.logger.log('Built-in templates already seeded — skipping');
    } else {
      this.logger.log(`Template seeding complete — ${created} template(s) created`);
    }
  }
}
