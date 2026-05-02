# Hybrid Scoring Integration - Complete Architecture Document

**Project:** Configurable Hybrid Scoring Engine for JIRA Projects  
**Status:** Architecture Phase  
**Version:** 1.0  
**Last Updated:** April 30, 2026  

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Overview](#system-overview)
3. [Architecture Decisions](#architecture-decisions)
4. [Database Schema](#database-schema)
5. [Backend Architecture (NestJS)](#backend-architecture-nestjs)
6. [Frontend Architecture (React)](#frontend-architecture-react)
7. [API Specifications](#api-specifications)
8. [Supabase RPC Functions](#supabase-rpc-functions)
9. [Data Flow & Configuration Inheritance](#data-flow--configuration-inheritance)
10. [Deployment Strategy](#deployment-strategy)
11. [Scaling Path (MVP → Enterprise)](#scaling-path-mvp--enterprise)
12. [Implementation Timeline](#implementation-timeline)

---

## Executive Summary

This document describes a **configurable, multi-tenant hybrid scoring system** for JIRA projects that combines:
- **Rule Engine:** Deterministic scoring based on project-specific rules
- **LLM Validation:** Contextual adjustments via Claude for nuanced scoring
- **Template Inheritance:** Reusable templates with per-project overrides
- **Full Audit Trail:** Config versioning, change tracking, and rollback capability

**Key Design Principles:**
- ✅ **Per-project customization:** Each JIRA project has its own scoring configuration
- ✅ **Template-driven:** Non-technical managers configure via templates + instruction tags
- ✅ **Form-based rules:** No coding required for rule definition
- ✅ **Scalable from day 1:** MVP for 5-25 projects, architected for 25-100+ projects
- ✅ **Audit-ready:** Full versioning, change logs, and rollback capability

---

## System Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        JIRA Integration                         │
│  (Existing: Fetch issues, extract configured fields)            │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Scoring Service (NestJS)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─ Scoring Engine Module ─────────────────────────────────┐   │
│  │  ├─ Load project config from cache                      │   │
│  │  ├─ Stage 1: Rule Engine (deterministic)                │   │
│  │  ├─ Stage 2: LLM Validation (contextual)                │   │
│  │  └─ Return hybrid score + metadata                      │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─ Template Manager Module (NEW) ─────────────────────────┐   │
│  │  ├─ CRUD: Create/list/update/delete templates           │   │
│  │  ├─ RPC: Apply template to project (inheritance logic)  │   │
│  │  └─ RPC: Test config against recent stories             │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─ Config Manager Module (NEW) ──────────────────────────┐    │
│  │  ├─ CRUD: Get/update project scoring config             │   │
│  │  ├─ RPC: Validate config rules                          │   │
│  │  ├─ Cache management (in-memory → Redis later)          │   │
│  │  └─ Config versioning & audit                           │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│           Supabase PostgreSQL + RPC Functions                   │
├─────────────────────────────────────────────────────────────────┤
│  • Templates table (pre-built + custom)                         │
│  • Project scoring configs (with inheritance)                   │
│  • Scoring history (audit log, versioning)                      │
│  • RPC functions (apply template, validate, test)               │
└─────────────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    React Frontend                               │
├─────────────────────────────────────────────────────────────────┤
│  JIRA Project Config Page (Integrated Tabs)                     │
│  ├─ Tab 1: Field Extraction (existing)                         │
│  ├─ Tab 2: Scoring Rules (NEW - template browser + rules)      │
│  ├─ Tab 3: Advanced Config (NEW - thresholds, weights, LLM)    │
│  └─ Tab 4: History & Audit (NEW - versioning + rollback)       │
└─────────────────────────────────────────────────────────────────┘
```

---

## Architecture Decisions

### Decision 1: Configuration Model - Template Inheritance (Option D)

**Selected:** Template Inheritance Model

**Rationale:**
- Templates are reusable across projects
- Project configs inherit from templates with field-level overrides
- Clean audit trail of what's inherited vs. customized
- Scales well as number of projects grows
- Easy to update templates and track cascading changes

**Structure:**
```
Template (e.g., "Business Value Template")
  ├─ Rules (deterministic scoring logic)
  ├─ LLM Prompt Base (context-aware adjustments)
  ├─ Instruction Tags (Strict, Lenient, Security-focused, etc.)
  ├─ Version
  └─ Metadata (created_by, description, etc.)

Project Scoring Config
  ├─ template_id (inheritance link)
  ├─ rule_overrides (which rules changed, if any)
  ├─ prompt_override_tags (which LLM tags customized)
  ├─ threshold_overrides (custom blocker/refinement/ready thresholds)
  ├─ weight_overrides (custom rule engine vs LLM weights)
  └─ version (tracks inheritance status)
```

---

### Decision 2: Database - Same Field Extraction, Per-Project Scoring (Option A + Option D)

**Selected:** Same JIRA fields across all projects, custom scoring per project

**Rationale:**
- Field extraction (Tab 1) is already configured globally
- All projects extract: title, description, AC count, constraints, custom fields
- Scoring configuration (Tab 2) is per-project (different templates, different rules)
- Simplifies architecture: no dynamic field mapping needed
- Allows focused configuration UI for scoring templates

---

### Decision 3: UI Architecture - Integrated Tabs in JIRA Config Page (Option C)

**Selected:** Modular tabs component within existing JIRA Config detail page

**Structure:**
```
/admin/jira-projects/:projectId/config

├── Tab 1: Field Extraction
│   └── (Existing - which fields to extract from JIRA)
│
├── Tab 2: Scoring Rules (NEW)
│   ├── Template browser (card grid)
│   ├── Selected template details
│   ├── Customize rules button
│   ├── Customize LLM prompt button
│   └── Test with recent stories
│
├── Tab 3: Advanced Configuration (NEW)
│   ├── Scoring thresholds (Blocker/Refinement/Ready)
│   ├── Hybrid scoring weights (Rule Engine vs LLM)
│   ├── Improvement strategy mapping
│   └── LLM model selection (Claude 3.5 Sonnet, Opus, etc.)
│
└── Tab 4: History & Audit (NEW)
    ├── Config change history
    ├── Who changed what, when
    ├── View old versions
    └── Rollback to previous version
```

---

### Decision 4: Rule Definition - Template-based Form Builder (Option E - Templates + Option C - Form)

**Selected:** Pre-built templates + custom templates + form-based rule builder

**Why:**
- Non-technical managers can configure rules without coding
- Structured form: `IF [field] [operator] [value] THEN [points]`
- Templates provide starting point, form allows customization
- Easier to validate and maintain than free-form JSON

**Rule Structure:**
```
Template: "Business Value Template"

Rules:
├── Rule 1: Business Value Keywords
│   ├── IF businessValue CONTAINS ["reduce time", "increase revenue"]
│   ├── THEN +2 points
│   └── Status: Enabled
│
├── Rule 2: Clear Acceptance Criteria
│   ├── IF acceptanceCriteria.length >= 3
│   ├── THEN +1 point
│   └── Status: Enabled
│
└── [+ Add Rule]
```

---

### Decision 5: LLM Prompt Customization - Instruction Tags + Edit (Option C)

**Selected:** Instruction tags (pre-built) + ability to edit final prompt

**Why:**
- Managers select from pre-defined instruction tags (safe, guided)
- Tags build the base LLM prompt dynamically
- Advanced users can edit final prompt if needed
- No free-form text entry (safer than open text box)

**Tags Example:**
```
Base Prompt: "You are a Senior QA Analyst validating a requirement..."

Instruction Tags (select any):
☐ Strict (enforce high standards, no lenient scoring)
☐ Lenient (be forgiving of minor gaps)
☐ Security-focused (prioritize security concerns)
☐ Performance-focused (prioritize performance & speed)

Final Prompt (auto-generated + editable):
[Shows merged prompt based on selected tags]

[Preview] button → Shows sample output
```

---

### Decision 6: Caching Strategy - In-memory for MVP, Redis for Scale (Option B → Option D)

**Selected:** Start with in-memory caching, migrate to Redis + versioning later

**MVP (Option B - In-Memory Caching):**
- Load all project configs at app startup
- Cache in NestJS service memory
- Config change event → reload cache
- <10ms scoring lookup
- Sufficient for 5-25 projects

**Scaling (Option D - Redis + Versioning):**
- Add version tracking to configs
- Redis cache with version-based TTL (5 minutes)
- Config change = new version → invalidate cache
- Query DB on cache miss (fallback safety)
- Ready for 25-100+ projects with minimal latency

---

### Decision 7: Configuration Testing - Test with Recent Stories (Option C)

**Selected:** Load last 10-20 scored stories, run new config against them, show side-by-side comparison

**Why:**
- Real data validation (not synthetic test cases)
- Managers see actual impact before deploying
- Highlights changed scores (old vs. new)
- Catches rule conflicts early

---

### Decision 8: Deployment - Immediate (Option A)

**Selected:** Config changes deploy immediately to all future scoring

**Why:**
- MVP with limited data (no need for gradual rollout)
- Simple, no staging overhead
- Can add gradual rollout later if needed

---

## Database Schema

### Table: `templates`

```sql
CREATE TABLE templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  is_builtin BOOLEAN DEFAULT false,  -- true for pre-built templates
  
  -- Rule Engine Configuration
  rules JSONB NOT NULL,  -- Array of rule objects
  
  -- LLM Configuration
  llm_prompt_base TEXT NOT NULL,  -- Base prompt for Claude
  llm_instruction_tags JSONB NOT NULL,  -- Available tags: ["Strict", "Lenient", "Security-focused", "Performance-focused"]
  
  -- Metadata
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  version INTEGER DEFAULT 1,
  
  CONSTRAINT valid_rules CHECK (jsonb_array_length(rules) > 0)
);

-- Index for fast template lookups
CREATE INDEX idx_templates_org ON templates(organization_id);
CREATE INDEX idx_templates_builtin ON templates(is_builtin);
```

### Table: `project_scoring_configs`

```sql
CREATE TABLE project_scoring_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES jira_projects(id),
  template_id UUID NOT NULL REFERENCES templates(id),
  
  -- Inheritance Model: what's overridden vs inherited
  rule_overrides JSONB DEFAULT NULL,  -- Only store changed rules
  prompt_override_tags JSONB DEFAULT NULL,  -- Only store customized tags
  
  -- Advanced Configuration
  threshold_blocker INTEGER DEFAULT 3,    -- Score <= 3 = BLOCKER
  threshold_refinement INTEGER DEFAULT 7, -- Score 4-6 = REFINEMENT, 7+ = READY
  
  -- Hybrid Scoring Weights
  rule_engine_weight DECIMAL(3,2) DEFAULT 0.5,  -- 0.0 to 1.0
  llm_adjustment_weight DECIMAL(3,2) DEFAULT 0.5,
  
  -- Improvement Strategy Mapping
  strategy_mapping JSONB DEFAULT '{
    "0-3": "MAJOR_REVISION",
    "4-6": "QUICK_FIX",
    "7-9": "READY"
  }',
  
  -- LLM Configuration
  llm_model VARCHAR(100) DEFAULT 'claude-opus-4-6',  -- Model selection
  llm_max_tokens INTEGER DEFAULT 1500,
  llm_confidence_threshold INTEGER DEFAULT 70,  -- Only trust LLM if confidence > this
  
  -- Status & Metadata
  is_active BOOLEAN DEFAULT true,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  CONSTRAINT valid_weights CHECK (
    rule_engine_weight + llm_adjustment_weight = 1.0
  )
);

CREATE INDEX idx_configs_project ON project_scoring_configs(project_id);
CREATE INDEX idx_configs_template ON project_scoring_configs(template_id);
```

### Table: `scoring_config_versions`

```sql
CREATE TABLE scoring_config_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id UUID NOT NULL REFERENCES project_scoring_configs(id) ON DELETE CASCADE,
  
  -- Full snapshot of config at this version
  config_snapshot JSONB NOT NULL,
  
  -- Change tracking
  changed_by UUID NOT NULL REFERENCES users(id),
  change_summary VARCHAR(500),  -- What changed (e.g., "Updated rule 'Business Value'")
  
  -- Audit trail
  created_at TIMESTAMP DEFAULT NOW(),
  is_current BOOLEAN DEFAULT false,  -- True for latest version
  
  -- Rollback capability
  can_rollback BOOLEAN DEFAULT true
);

CREATE INDEX idx_versions_config ON scoring_config_versions(config_id);
CREATE INDEX idx_versions_current ON scoring_config_versions(config_id, is_current);
```

### Table: `template_audit_log`

```sql
CREATE TABLE template_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  action VARCHAR(50) NOT NULL,  -- 'CREATE', 'UPDATE', 'DELETE', 'USED_IN_PROJECT'
  changed_by UUID NOT NULL REFERENCES users(id),
  
  old_value JSONB,
  new_value JSONB,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_template ON template_audit_log(template_id);
CREATE INDEX idx_audit_action ON template_audit_log(action);
```

---

## Backend Architecture (NestJS)

### Module Structure

```
src/
├── scoring/
│   ├── scoring.controller.ts          # API endpoints
│   ├── scoring.service.ts             # Hybrid scoring logic (rule + LLM)
│   ├── scoring-cache.service.ts       # Config caching (in-memory MVP)
│   └── scoring.module.ts
│
├── templates/
│   ├── templates.controller.ts        # CRUD: /api/templates
│   ├── templates.service.ts           # Template logic
│   ├── template-inheritance.service.ts # Template inheritance & overrides
│   └── templates.module.ts
│
├── project-config/
│   ├── project-config.controller.ts   # CRUD: /api/projects/:id/scoring-config
│   ├── project-config.service.ts      # Project config logic
│   ├── config-versioning.service.ts   # Versioning & rollback
│   ├── config-validation.service.ts   # Validate rules, weights, thresholds
│   └── project-config.module.ts
│
├── config-testing/
│   ├── config-testing.controller.ts   # /api/projects/:id/test-config
│   ├── config-testing.service.ts      # Test config against recent stories
│   └── config-testing.module.ts
│
├── database/
│   ├── database.service.ts            # Supabase client wrapper
│   └── rpc.service.ts                 # RPC function calls
│
└── app.module.ts
```

### Key Services

#### 1. ScoringService (Existing + Enhanced)

```typescript
// src/scoring/scoring.service.ts

@Injectable()
export class ScoringService {
  constructor(
    private scoringCacheService: ScoringCacheService,
    private configService: ConfigService,
    private llmService: LlmService  // Claude API calls
  ) {}

  async scoreStory(projectId: string, story: UserStory): Promise<ScoringResult> {
    // Step 1: Load project config (from cache)
    const config = await this.scoringCacheService.getProjectConfig(projectId);
    
    // Step 2: Rebuild inherited config (apply overrides)
    const effectiveConfig = await this.applyInheritance(config);
    
    // Step 3: Stage 1 - Rule Engine (deterministic)
    const ruleScore = this.scoreByRules(story, effectiveConfig.rules);
    
    // Step 4: Stage 2 - LLM Validation (contextual)
    const llmResult = await this.llmService.validateScore(
      story,
      ruleScore,
      effectiveConfig.llm_prompt_base,
      effectiveConfig.prompt_override_tags
    );
    
    // Step 5: Combine scores using weights
    const finalScore = this.combineScores(
      ruleScore,
      llmResult.adjustment,
      effectiveConfig.rule_engine_weight,
      effectiveConfig.llm_adjustment_weight
    );
    
    // Step 6: Determine strategy & confidence
    return {
      rulesScore: ruleScore,
      llmAdjustment: llmResult.adjustment,
      finalScore: Math.max(0, Math.min(9, finalScore)),
      improvementStrategy: this.getStrategy(finalScore, effectiveConfig),
      confidence: llmResult.confidence,
      breakdown: { ...ruleScore, llmReasoning: llmResult.reasoning }
    };
  }

  private scoreByRules(story: UserStory, rules: Rule[]): number {
    let score = 0;
    const breakdown: any = {};

    for (const rule of rules) {
      if (!rule.enabled) continue;

      const matches = this.evaluateRuleCondition(story, rule.condition);
      if (matches) {
        score += rule.points;
        breakdown[rule.name] = rule.points;
      }
    }

    return Math.min(9, score);
  }

  private evaluateRuleCondition(story: UserStory, condition: RuleCondition): boolean {
    const value = this.getFieldValue(story, condition.field);
    
    switch (condition.operator) {
      case 'equals':
        return value === condition.value;
      case 'contains':
        return value.toString().includes(condition.value);
      case 'greaterThan':
        return Number(value) > Number(condition.value);
      case 'lessThan':
        return Number(value) < Number(condition.value);
      default:
        return false;
    }
  }

  private combineScores(
    ruleScore: number,
    llmAdjustment: number,
    ruleWeight: number,
    llmWeight: number
  ): number {
    return (ruleScore * ruleWeight) + (llmAdjustment * llmWeight);
  }
}
```

#### 2. TemplateInheritanceService (New)

```typescript
// src/templates/template-inheritance.service.ts

@Injectable()
export class TemplateInheritanceService {
  constructor(private supabase: SupabaseService) {}

  /**
   * Apply template inheritance: merge template + project overrides
   */
  async applyInheritance(
    template: Template,
    projectConfig: ProjectScoringConfig
  ): Promise<EffectiveConfig> {
    // Start with template values
    let effectiveConfig = {
      rules: template.rules,
      llm_prompt_base: template.llm_prompt_base,
      llm_instruction_tags: template.llm_instruction_tags,
      rule_engine_weight: 0.5,
      llm_adjustment_weight: 0.5,
      threshold_blocker: 3,
      threshold_refinement: 7
    };

    // Override with project-specific values
    if (projectConfig.rule_overrides) {
      effectiveConfig.rules = this.applyRuleOverrides(
        effectiveConfig.rules,
        projectConfig.rule_overrides
      );
    }

    if (projectConfig.prompt_override_tags) {
      effectiveConfig.llm_instruction_tags = {
        ...effectiveConfig.llm_instruction_tags,
        selected: projectConfig.prompt_override_tags
      };
    }

    if (projectConfig.threshold_blocker) {
      effectiveConfig.threshold_blocker = projectConfig.threshold_blocker;
    }

    return effectiveConfig;
  }

  /**
   * Apply rule overrides: update specific rules while keeping others from template
   */
  private applyRuleOverrides(
    templateRules: Rule[],
    overrides: RuleOverride[]
  ): Rule[] {
    return templateRules.map(rule => {
      const override = overrides.find(o => o.rule_id === rule.id);
      return override ? { ...rule, ...override } : rule;
    });
  }

  /**
   * Track which parts are inherited vs customized
   */
  async getInheritanceStatus(
    projectId: string
  ): Promise<InheritanceStatus> {
    const config = await this.supabase.client
      .from('project_scoring_configs')
      .select('*, templates(*)');

    return {
      template: config.data[0].templates,
      overrides: {
        rules: config.data[0].rule_overrides?.length || 0,
        prompts: config.data[0].prompt_override_tags ? 'customized' : 'inherited',
        thresholds: config.data[0].threshold_overrides ? 'customized' : 'inherited'
      }
    };
  }
}
```

#### 3. ConfigVersioningService (New)

```typescript
// src/project-config/config-versioning.service.ts

@Injectable()
export class ConfigVersioningService {
  constructor(private supabase: SupabaseService) {}

  /**
   * Save new version when config changes
   */
  async saveVersion(
    configId: string,
    configSnapshot: any,
    changedBy: string,
    changeSummary: string
  ): Promise<void> {
    // Mark old version as not current
    await this.supabase.client
      .from('scoring_config_versions')
      .update({ is_current: false })
      .eq('config_id', configId)
      .eq('is_current', true);

    // Save new version
    await this.supabase.client
      .from('scoring_config_versions')
      .insert({
        config_id: configId,
        config_snapshot: configSnapshot,
        changed_by: changedBy,
        change_summary: changeSummary,
        is_current: true,
        created_at: new Date().toISOString()
      });
  }

  /**
   * Get config history
   */
  async getHistory(configId: string, limit: number = 20) {
    return this.supabase.client
      .from('scoring_config_versions')
      .select('id, change_summary, created_at, changed_by, can_rollback')
      .eq('config_id', configId)
      .order('created_at', { ascending: false })
      .limit(limit);
  }

  /**
   * Rollback to previous version
   */
  async rollback(versionId: string, configId: string, rolledBackBy: string) {
    // Get old version
    const oldVersion = await this.supabase.client
      .from('scoring_config_versions')
      .select('config_snapshot')
      .eq('id', versionId)
      .single();

    // Update current config
    await this.supabase.client
      .from('project_scoring_configs')
      .update(oldVersion.data.config_snapshot)
      .eq('id', configId);

    // Save new version marking the rollback
    await this.saveVersion(
      configId,
      oldVersion.data.config_snapshot,
      rolledBackBy,
      `Rolled back to version from ${new Date(oldVersion.data.created_at).toLocaleDateString()}`
    );
  }
}
```

#### 4. ScoringCacheService (New)

```typescript
// src/scoring/scoring-cache.service.ts

@Injectable()
export class ScoringCacheService implements OnModuleInit {
  private configCache: Map<string, ProjectScoringConfig> = new Map();
  private readonly CACHE_UPDATE_INTERVAL = 60000;  // 60 seconds

  constructor(
    private supabase: SupabaseService,
    private eventEmitter: EventEmitter2
  ) {
    this.eventEmitter.on('config.updated', (projectId) =>
      this.invalidateCache(projectId)
    );
  }

  async onModuleInit() {
    // Load all configs on startup
    await this.refreshAllConfigs();
    
    // Periodic refresh (optional for MVP)
    setInterval(() => this.refreshAllConfigs(), this.CACHE_UPDATE_INTERVAL);
  }

  async getProjectConfig(projectId: string): Promise<ProjectScoringConfig> {
    return this.configCache.get(projectId);
  }

  private async refreshAllConfigs() {
    const configs = await this.supabase.client
      .from('project_scoring_configs')
      .select('*')
      .eq('is_active', true);

    for (const config of configs.data) {
      this.configCache.set(config.project_id, config);
    }
  }

  private invalidateCache(projectId: string) {
    this.configCache.delete(projectId);
    // Reload this config
    this.supabase.client
      .from('project_scoring_configs')
      .select('*')
      .eq('project_id', projectId)
      .single()
      .then(({ data }) => {
        this.configCache.set(projectId, data);
      });
  }
}
```

---

## Frontend Architecture (React)

### Component Structure

```
src/
├── pages/
│   └── admin/
│       └── jira-projects/
│           └── [projectId]/
│               └── config/
│                   └── JiraProjectConfigPage.tsx
│
├── features/
│   ├── scoring-config/
│   │   ├── components/
│   │   │   ├── ScoringRulesTab.tsx          (Tab 2)
│   │   │   ├── AdvancedConfigTab.tsx        (Tab 3)
│   │   │   ├── HistoryAuditTab.tsx          (Tab 4)
│   │   │   ├── TemplateCard.tsx             (Template browser card)
│   │   │   ├── RuleBuilder.tsx              (Form-based rule editor)
│   │   │   ├── LlmPromptConfigurator.tsx    (Tag selector + editor)
│   │   │   ├── TestConfigPanel.tsx          (Test with recent stories)
│   │   │   └── ConfigAuditLog.tsx           (Change history + rollback)
│   │   │
│   │   ├── hooks/
│   │   │   ├── useScoringConfig.ts          (Fetch/update config)
│   │   │   ├── useTemplates.ts              (Template management)
│   │   │   ├── useConfigValidation.ts       (Validate rules, weights)
│   │   │   └── useConfigTesting.ts          (Test config)
│   │   │
│   │   ├── types/
│   │   │   ├── scoring-config.types.ts
│   │   │   ├── template.types.ts
│   │   │   └── rule.types.ts
│   │   │
│   │   └── scoring-config.module.ts
│   │
│   └── ...other features
│
└── ...other directories
```

### Key Components

#### 1. JiraProjectConfigPage.tsx (Main Page)

```typescript
// Integrates all tabs into one page

const JiraProjectConfigPage: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [activeTab, setActiveTab] = useState<'extraction' | 'scoring' | 'advanced' | 'history'>('extraction');

  return (
    <div className="jira-project-config">
      <h1>JIRA Project Configuration: {projectId}</h1>
      
      <Tabs activeTab={activeTab} onChange={setActiveTab}>
        <Tab name="extraction" label="Field Extraction">
          {/* Existing component - no changes */}
          <FieldExtractionTab projectId={projectId} />
        </Tab>

        <Tab name="scoring" label="Scoring Rules">
          <ScoringRulesTab projectId={projectId} />
        </Tab>

        <Tab name="advanced" label="Advanced Configuration">
          <AdvancedConfigTab projectId={projectId} />
        </Tab>

        <Tab name="history" label="History & Audit">
          <HistoryAuditTab projectId={projectId} />
        </Tab>
      </Tabs>
    </div>
  );
};
```

#### 2. ScoringRulesTab.tsx (Tab 2)

```typescript
// Template browser + rule customization

const ScoringRulesTab: React.FC<{ projectId: string }> = ({ projectId }) => {
  const { templates, loading } = useTemplates();
  const { config, updateConfig } = useScoringConfig(projectId);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [showRuleBuilder, setShowRuleBuilder] = useState(false);

  return (
    <div className="scoring-rules-tab">
      {!selectedTemplate ? (
        <>
          <h2>Select a Scoring Template</h2>
          <div className="template-browser">
            {templates.map(template => (
              <TemplateCard
                key={template.id}
                template={template}
                onSelect={() => setSelectedTemplate(template)}
                isSelected={config?.template_id === template.id}
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <button onClick={() => setSelectedTemplate(null)}>← Back to templates</button>
          
          <TemplateDetails template={selectedTemplate} />
          
          <button onClick={() => setShowRuleBuilder(!showRuleBuilder)}>
            {showRuleBuilder ? 'Hide' : 'Customize Rules'}
          </button>

          {showRuleBuilder && (
            <RuleBuilder
              rules={config?.rule_overrides || selectedTemplate.rules}
              onSave={(rules) => updateConfig({ rule_overrides: rules })}
            />
          )}

          <button onClick={() => setSelectedTemplate(null)}>
            Use This Template
          </button>
        </>
      )}
    </div>
  );
};
```

#### 3. RuleBuilder.tsx (Form-based rule editor)

```typescript
// Form builder for rules: IF [field] [operator] [value] THEN [points]

const RuleBuilder: React.FC<{ rules: Rule[]; onSave: (rules: Rule[]) => void }> = ({
  rules,
  onSave
}) => {
  const [editingRules, setEditingRules] = useState<Rule[]>(rules);

  return (
    <div className="rule-builder">
      <h3>Customize Rules</h3>

      {editingRules.map((rule, idx) => (
        <RuleRow
          key={rule.id}
          rule={rule}
          onChange={(updated) => {
            const newRules = [...editingRules];
            newRules[idx] = updated;
            setEditingRules(newRules);
          }}
          onDelete={() => {
            setEditingRules(editingRules.filter((_, i) => i !== idx));
          }}
        />
      ))}

      <button onClick={() => {
        setEditingRules([
          ...editingRules,
          { id: generateId(), name: '', condition: {}, points: 0, enabled: true }
        ]);
      }}>
        + Add Rule
      </button>

      <button onClick={() => onSave(editingRules)}>Save Rules</button>
    </div>
  );
};

const RuleRow: React.FC<{
  rule: Rule;
  onChange: (rule: Rule) => void;
  onDelete: () => void;
}> = ({ rule, onChange, onDelete }) => {
  return (
    <div className="rule-row">
      <input
        value={rule.name}
        onChange={(e) => onChange({ ...rule, name: e.target.value })}
        placeholder="Rule name (e.g., 'Business Value Keywords')"
      />

      <select
        value={rule.condition.field}
        onChange={(e) =>
          onChange({
            ...rule,
            condition: { ...rule.condition, field: e.target.value }
          })
        }
      >
        <option value="">Select field</option>
        <option value="title">Title</option>
        <option value="description">Description</option>
        <option value="businessValue">Business Value</option>
        <option value="acceptanceCriteria">AC Count</option>
        <option value="constraints">Constraints Count</option>
      </select>

      <select
        value={rule.condition.operator}
        onChange={(e) =>
          onChange({
            ...rule,
            condition: { ...rule.condition, operator: e.target.value }
          })
        }
      >
        <option value="">Select operator</option>
        <option value="equals">Equals</option>
        <option value="contains">Contains</option>
        <option value="greaterThan">&gt;</option>
        <option value="lessThan">&lt;</option>
      </select>

      <input
        value={rule.condition.value}
        onChange={(e) =>
          onChange({
            ...rule,
            condition: { ...rule.condition, value: e.target.value }
          })
        }
        placeholder="Value"
      />

      <span>THEN</span>

      <input
        type="number"
        value={rule.points}
        onChange={(e) => onChange({ ...rule, points: Number(e.target.value) })}
        placeholder="Points"
        min="0"
        max="9"
      />

      <label>
        <input
          type="checkbox"
          checked={rule.enabled}
          onChange={(e) => onChange({ ...rule, enabled: e.target.checked })}
        />
        Enabled
      </label>

      <button onClick={onDelete}>Delete</button>
    </div>
  );
};
```

#### 4. LlmPromptConfigurator.tsx (Tab 2 - LLM customization)

```typescript
const LlmPromptConfigurator: React.FC<{
  template: Template;
  onSave: (tags: string[], prompt: string) => void;
}> = ({ template, onSave }) => {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [finalPrompt, setFinalPrompt] = useState(template.llm_prompt_base);

  const handleTagChange = (tag: string) => {
    const updated = selectedTags.includes(tag)
      ? selectedTags.filter(t => t !== tag)
      : [...selectedTags, tag];
    
    setSelectedTags(updated);
    // Recompute final prompt based on tags
    setFinalPrompt(computeFinalPrompt(template.llm_prompt_base, updated));
  };

  return (
    <div className="llm-prompt-configurator">
      <h3>Customize LLM Prompt</h3>

      <div className="base-prompt">
        <p><strong>Base Prompt:</strong></p>
        <code>{template.llm_prompt_base}</code>
      </div>

      <div className="instruction-tags">
        <p><strong>Instruction Tags (select any that apply):</strong></p>
        {template.llm_instruction_tags.map(tag => (
          <label key={tag.id}>
            <input
              type="checkbox"
              checked={selectedTags.includes(tag.id)}
              onChange={() => handleTagChange(tag.id)}
            />
            <strong>{tag.name}</strong>
            <p className="tag-description">{tag.description}</p>
          </label>
        ))}
      </div>

      <div className="final-prompt-editor">
        <p><strong>Final Prompt (editable):</strong></p>
        <textarea
          value={finalPrompt}
          onChange={(e) => setFinalPrompt(e.target.value)}
          rows={10}
        />
      </div>

      <button>Preview (test with sample story)</button>
      <button onClick={() => onSave(selectedTags, finalPrompt)}>
        Save Prompt Configuration
      </button>
    </div>
  );
};
```

#### 5. AdvancedConfigTab.tsx (Tab 3)

```typescript
const AdvancedConfigTab: React.FC<{ projectId: string }> = ({ projectId }) => {
  const { config, updateConfig } = useScoringConfig(projectId);

  return (
    <div className="advanced-config-tab">
      <h2>Advanced Configuration</h2>

      {/* Scoring Thresholds */}
      <section className="thresholds">
        <h3>Scoring Thresholds</h3>
        <label>
          Blocker threshold (score ≤): 
          <input
            type="number"
            value={config.threshold_blocker}
            onChange={(e) => updateConfig({ threshold_blocker: Number(e.target.value) })}
            min="0"
            max="9"
          />
        </label>
        <label>
          Refinement threshold (score ≤):
          <input
            type="number"
            value={config.threshold_refinement}
            onChange={(e) => updateConfig({ threshold_refinement: Number(e.target.value) })}
            min="0"
            max="9"
          />
        </label>
      </section>

      {/* Hybrid Scoring Weights */}
      <section className="weights">
        <h3>Hybrid Scoring Weights</h3>
        <p>How much to weight rule engine vs LLM adjustments (must sum to 100%):</p>
        <label>
          Rule Engine Weight:
          <input
            type="range"
            value={config.rule_engine_weight * 100}
            onChange={(e) => {
              const val = Number(e.target.value) / 100;
              updateConfig({
                rule_engine_weight: val,
                llm_adjustment_weight: 1 - val
              });
            }}
            min="0"
            max="100"
          />
          {Math.round(config.rule_engine_weight * 100)}%
        </label>

        <label>
          LLM Weight:
          {Math.round(config.llm_adjustment_weight * 100)}%
        </label>
      </section>

      {/* LLM Configuration */}
      <section className="llm-config">
        <h3>LLM Configuration</h3>
        <label>
          Model:
          <select value={config.llm_model} onChange={(e) => updateConfig({ llm_model: e.target.value })}>
            <option value="claude-opus-4-6">Claude Opus 4.6</option>
            <option value="claude-sonnet-4-6">Claude Sonnet 4.6</option>
            <option value="claude-haiku">Claude Haiku</option>
          </select>
        </label>

        <label>
          Max Tokens:
          <input
            type="number"
            value={config.llm_max_tokens}
            onChange={(e) => updateConfig({ llm_max_tokens: Number(e.target.value) })}
            min="500"
            max="4000"
          />
        </label>

        <label>
          Confidence Threshold (only trust LLM if confidence ≥):
          <input
            type="number"
            value={config.llm_confidence_threshold}
            onChange={(e) => updateConfig({ llm_confidence_threshold: Number(e.target.value) })}
            min="0"
            max="100"
          />
          %
        </label>
      </section>

      <button onClick={() => updateConfig(config)}>Save Advanced Config</button>
    </div>
  );
};
```

---

## API Specifications

### REST Endpoints (NestJS)

#### Templates API

```
GET    /api/templates                      # List all templates
POST   /api/templates                      # Create new template
GET    /api/templates/:id                  # Get template details
PUT    /api/templates/:id                  # Update template
DELETE /api/templates/:id                  # Delete template (soft delete)

GET    /api/templates/builtin              # List pre-built templates
GET    /api/templates/organization/:orgId  # List org's custom templates
```

#### Project Scoring Config API

```
GET    /api/projects/:projectId/scoring-config          # Get current config
POST   /api/projects/:projectId/scoring-config          # Create/initialize config
PUT    /api/projects/:projectId/scoring-config          # Update config
DELETE /api/projects/:projectId/scoring-config          # Deactivate config

POST   /api/projects/:projectId/scoring-config/test     # Test config (RPC)
POST   /api/projects/:projectId/scoring-config/validate # Validate rules (RPC)
```

#### Config History & Versioning API

```
GET    /api/projects/:projectId/scoring-config/history      # Get change history
GET    /api/projects/:projectId/scoring-config/versions/:id  # Get specific version
POST   /api/projects/:projectId/scoring-config/rollback      # Rollback to version
```

#### Scoring API (Existing)

```
POST   /api/score                 # Score a story (uses cached config)
POST   /api/batch-score           # Batch score multiple stories
```

---

## Supabase RPC Functions

### RPC: `apply_template_to_project`

```sql
CREATE OR REPLACE FUNCTION apply_template_to_project(
  p_project_id UUID,
  p_template_id UUID,
  p_rule_overrides JSONB DEFAULT NULL,
  p_changed_by UUID
) RETURNS project_scoring_configs AS $$
DECLARE
  v_config_id UUID;
BEGIN
  -- Create or update config
  INSERT INTO project_scoring_configs (project_id, template_id, rule_overrides, changed_by)
  VALUES (p_project_id, p_template_id, p_rule_overrides, p_changed_by)
  ON CONFLICT (project_id) 
  DO UPDATE SET 
    template_id = p_template_id,
    rule_overrides = p_rule_overrides,
    updated_at = NOW()
  RETURNING id INTO v_config_id;

  -- Log version
  INSERT INTO scoring_config_versions (config_id, config_snapshot, changed_by, change_summary)
  SELECT 
    v_config_id,
    row_to_json(psc.*),
    p_changed_by,
    'Applied template: ' || (SELECT name FROM templates WHERE id = p_template_id)
  FROM project_scoring_configs psc WHERE psc.id = v_config_id;

  RETURN (SELECT * FROM project_scoring_configs WHERE id = v_config_id);
END;
$$ LANGUAGE plpgsql;
```

### RPC: `test_config_with_stories`

```sql
CREATE OR REPLACE FUNCTION test_config_with_stories(
  p_project_id UUID,
  p_limit INT DEFAULT 10
) RETURNS TABLE(
  story_id VARCHAR,
  old_score INT,
  new_score INT,
  changed BOOLEAN,
  old_strategy VARCHAR,
  new_strategy VARCHAR
) AS $$
BEGIN
  -- Get recent scored stories
  -- Run current config against them
  -- Compare old vs new scores
  -- Return comparison results
  
  -- This would integrate with your JIRA scoring history
  RETURN QUERY
  SELECT /* comparison logic */;
END;
$$ LANGUAGE plpgsql;
```

---

## Data Flow & Configuration Inheritance

### Configuration Inheritance Flow

```
User selects template in Tab 2
            │
            ▼
┌─────────────────────────────────────────────────┐
│ Template (Pre-built or Custom)                  │
│ ├─ rules: [Rule1, Rule2, Rule3, ...]            │
│ ├─ llm_prompt_base: "You are a QA analyst..."   │
│ ├─ llm_instruction_tags: [Strict, Lenient, ...] │
│ └─ version: 1                                   │
└────────────────────┬────────────────────────────┘
                     │
        (inheritance applied)
                     │
                     ▼
┌─────────────────────────────────────────────────────┐
│ Project Scoring Config                              │
│ ├─ template_id: <reference>                         │
│ ├─ rule_overrides: { Rule1: { points: 3 } }        │ (only diffs)
│ ├─ prompt_override_tags: ["Security-focused"]       │ (customized)
│ ├─ threshold_blocker: 3 (inherited from template)   │
│ └─ llm_model: "claude-opus-4-6" (customized)        │
└────────────────────┬────────────────────────────────┘
                     │
    (at scoring time, rebuild effective config)
                     │
                     ▼
┌────────────────────────────────────────────────────────────┐
│ Effective Config (for scoring)                             │
│ ├─ rules: [Rule1 (overridden), Rule2, Rule3, ...]         │
│ ├─ llm_prompt: base + "Security-focused" instruction      │
│ ├─ thresholds, weights, strategy mapping                   │
│ └─ Ready to score!                                         │
└────────────────────────────────────────────────────────────┘
```

### Scoring Flow with Configured Rules

```
User uploads JIRA issue
        │
        ▼
┌──────────────────────────────┐
│ Extract Fields (Tab 1)        │
│ (title, AC count, etc.)      │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────────────────────┐
│ Load Project Config (from cache)             │
│ Apply inheritance (template + overrides)     │
└──────────────┬───────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────┐
│ Stage 1: Rule Engine Scoring                 │
│ - Evaluate each rule against extracted fields│
│ - Sum points: IF title contains "urgent"     │
│   THEN +2 points, IF AC count >= 3 THEN +1  │
│ - Result: ruleScore = 5/9                    │
└──────────────┬───────────────────────────────┘
               │
               ▼
┌────────────────────────────────────────────────────────┐
│ Stage 2: LLM Contextual Validation                     │
│ - Call Claude with customized prompt                   │
│ - Include instruction tags (e.g., "Security-focused")  │
│ - Claude reviews: "Score is fair, but security aspect  │
│   wasn't considered. Adjust +1."                       │
│ - Result: llmAdjustment = +1, confidence = 85%         │
└──────────────┬───────────────────────────────────────┘
               │
               ▼
┌────────────────────────────────────────────────────────┐
│ Combine Scores (weighted)                              │
│ - ruleScore (5) × rule_weight (0.6) = 3.0            │
│ - llmAdjustment (1) × llm_weight (0.4) = 0.4          │
│ - finalScore = 3.4 → clamped to 3                      │
└──────────────┬───────────────────────────────────────┘
               │
               ▼
┌────────────────────────────────────────────────────────┐
│ Determine Strategy & Confidence                        │
│ - Score 3 = BLOCKER (threshold: ≤3)                   │
│ - Confidence: 85%                                      │
│ - Recommendation: "MAJOR_REVISION needed"              │
└──────────────┬───────────────────────────────────────┘
               │
               ▼
   Return ScoringResult to user
```

---

## Deployment Strategy

### Phase 1: MVP Deployment (Week 1-4)

**Scope:** 5-25 projects, in-memory caching, immediate deployment

**Components:**
- Template browser (pre-built templates only)
- Form-based rule builder
- Basic advanced config (thresholds, weights)
- Simple change history (no rollback yet)

**Deployment:**
```
1. Create Supabase tables (templates, project_scoring_configs)
2. Deploy NestJS modules (scoring-config, templates, project-config)
3. Deploy React components (tabs in JIRA config page)
4. Load pre-built templates into DB
5. Test with 5 pilot projects
6. Gradual rollout to remaining projects
```

### Phase 2: Custom Templates & Advanced Features (Week 5-8)

**Add:**
- Custom template creation UI
- LLM prompt customization (tags + editor)
- Full audit log with rollback
- Config testing (test with recent stories)

### Phase 3: Scaling Phase (Week 9-12)

**Migrate to:**
- Redis caching (replace in-memory)
- Config versioning RPC functions
- Gradual deployment strategy (if needed)

---

## Scaling Path (MVP → Enterprise)

### MVP (5-25 projects)
- In-memory config caching
- Simple JSON validation
- No gradual deployment needed

### Growth (25-100+ projects)
- Migrate to Redis caching
- Add config versioning RPC
- Implement gradual rollout if needed
- Add org-level template management

### Enterprise
- Multi-org support (if SaaS)
- Advanced RBAC (role-based access control)
- Audit compliance reporting
- Template marketplace (share across orgs)

---

## Implementation Timeline

### Week 1-2: Database & Backend Foundations
- [ ] Create Supabase tables (templates, configs, versions)
- [ ] Build NestJS modules (templates, project-config, scoring-cache)
- [ ] Implement REST endpoints for CRUD
- [ ] Load pre-built templates

### Week 3-4: Frontend & UI Integration
- [ ] Create React tabs component
- [ ] Build template browser (card grid)
- [ ] Implement rule builder (form-based)
- [ ] Integrate into existing JIRA config page
- [ ] Test with pilot projects

### Week 5-6: Advanced Features
- [ ] Custom template creation
- [ ] LLM prompt customization (tags + editor)
- [ ] Advanced config tab (thresholds, weights, LLM model)
- [ ] Config testing (test with recent stories)

### Week 7-8: Audit & Versioning
- [ ] Implement config versioning service
- [ ] Build audit log UI
- [ ] Add rollback functionality
- [ ] Full audit trail in DB

### Week 9: Testing & QA
- [ ] End-to-end testing
- [ ] Performance testing
- [ ] Security review

### Week 10+: Scaling Preparation
- [ ] Migrate to Redis caching
- [ ] Load testing for scale
- [ ] Gradual deployment infrastructure (optional)

---

## File Structure Summary

```
Backend (NestJS):
├── src/scoring/
│   ├── scoring.service.ts (hybrid scoring logic)
│   ├── scoring-cache.service.ts (MVP caching)
│   └── scoring.module.ts
│
├── src/templates/
│   ├── templates.service.ts (template CRUD)
│   ├── template-inheritance.service.ts (inheritance logic)
│   └── templates.module.ts
│
├── src/project-config/
│   ├── project-config.service.ts (config management)
│   ├── config-versioning.service.ts (versioning & rollback)
│   └── project-config.module.ts
│
├── src/config-testing/
│   ├── config-testing.service.ts (test with recent stories)
│   └── config-testing.module.ts
│
└── src/database/
    ├── database.service.ts (Supabase wrapper)
    └── rpc.service.ts (RPC function calls)

Frontend (React):
├── src/features/scoring-config/
│   ├── components/
│   │   ├── ScoringRulesTab.tsx
│   │   ├── AdvancedConfigTab.tsx
│   │   ├── HistoryAuditTab.tsx
│   │   ├── RuleBuilder.tsx
│   │   └── LlmPromptConfigurator.tsx
│   │
│   ├── hooks/
│   │   ├── useScoringConfig.ts
│   │   ├── useTemplates.ts
│   │   └── useConfigTesting.ts
│   │
│   └── types/
│       ├── scoring-config.types.ts
│       └── template.types.ts

Database (Supabase):
├── tables/
│   ├── templates
│   ├── project_scoring_configs
│   ├── scoring_config_versions
│   └── template_audit_log
│
└── rpc_functions/
    ├── apply_template_to_project
    └── test_config_with_stories
```

---

## Key Design Patterns

### 1. Template Inheritance Pattern
- Templates define base configuration
- Project configs reference templates with overrides
- Only differences stored (reduces data duplication)
- Easy to update templates across projects

### 2. Separation of Concerns
- **Scoring Service:** Rule engine + LLM orchestration
- **Template Service:** Template management & reusability
- **Config Service:** Project-specific configuration
- **Versioning Service:** Audit & history
- **Cache Service:** Performance optimization

### 3. Event-Driven Config Updates
- Config change → Event emitted
- Cache invalidated automatically
- No manual cache refresh needed

### 4. RPC Functions for Complex Logic
- Template inheritance handled in DB
- Config testing done server-side
- Reduces client-side complexity

---

## Security Considerations

1. **Field-level Access Control:** RLS (Row Level Security) in Supabase
   - Users can only see/modify their organization's configs
   
2. **Audit Trail:** Every config change logged
   - Who changed what, when, and why
   - Full version history for compliance
   
3. **LLM Prompt Validation:** No free-form text entry
   - Only pre-defined instruction tags + controlled editing
   - Prevents injection attacks
   
4. **Rule Validation:** Server-side validation
   - Only valid field names, operators accepted
   - Prevents malicious rule definitions

---

## Monitoring & Debugging

### Metrics to Track
- Template usage (which templates most popular)
- Config change frequency (are projects customizing a lot?)
- Scoring latency (rule engine vs LLM)
- Config test success rate (are configs working as expected?)

### Logging Strategy
- Log all config changes (audit trail)
- Log scoring performance (by project)
- Log LLM API calls (cost tracking)
- Log cache hit/miss rates (optimization insights)

---

## Conclusion

This architecture provides a **scalable, flexible, configurable hybrid scoring system** that:

✅ **Starts simple** (MVP with templates + form builder)  
✅ **Grows with your needs** (custom templates, advanced config, enterprise features)  
✅ **Maintains audit trail** (full versioning + rollback)  
✅ **Optimized for performance** (caching, RPC functions)  
✅ **Secure by design** (field-level access, prompt validation, versioning)  

The phased implementation timeline allows you to ship MVP quickly while maintaining a clear path to enterprise-grade features.

---

**Next Steps:**
1. Review this architecture with your team
2. Validate Supabase schema design
3. Begin Phase 1 implementation (database + backend)
4. Set up CI/CD pipeline for smooth deployment
5. Schedule kick-off meeting with stakeholders
