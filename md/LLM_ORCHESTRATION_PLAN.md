# LLM Provider & Tuning Setup - Master Plan

## Objective
Remove all LLM Provider and LLM Tuning configuration from `.env` and `docker-compose.yml`. Move everything to the **LLM Orchestration page** (already exists at `/admin/llm`).

---

## 1. PARAMETERS ALREADY AVAILABLE IN LLM ORCHESTRATION PAGE ✅

### A. Global Default Routing (Per-Provider)

```
PRIMARY PROVIDER SETUP:
├─ PRIMARY_PROVIDER                  ✅ Dropdown selector
├─ PRIMARY_MODEL_SIMPLE              ✅ Model dropdown (dynamic per provider)
└─ PRIMARY_MODEL_LARGE               ✅ Model dropdown (dynamic per provider)

FALLBACK PROVIDER SETUP:
├─ FALLBACK_PROVIDER                 ✅ Dropdown selector
├─ FALLBACK_MODEL_SIMPLE             ✅ Model dropdown (dynamic per provider)
└─ FALLBACK_MODEL_LARGE              ✅ Model dropdown (dynamic per provider)
```

**Available Providers in UI:**
- Groq
- OpenAI
- Google Gemini
- Anthropic Claude
- TestLeaf

**Models Per Provider:**
```
GROQ:
  - Simple: llama-3.1-8b-instant, llama-3.2-3b-preview, gemma2-9b-it, mixtral-8x7b-32768
  - Large: qwen/qwen3-32b, llama-3.3-70b-versatile

OPENAI:
  - Simple: gpt-5.4-mini, gpt-5.4-mini-2026-03-17
  - Large: gpt-5.4

TESTLEAF:
  - Simple: testleaf-fast, testleaf-lite
  - Large: testleaf-pro, testleaf-ultra

GEMINI:
  - Simple: gemini-1.5-flash, gemini-2.0-flash-lite, gemini-2.0-flash
  - Large: gemini-1.5-pro, gemini-2.5-pro

ANTHROPIC:
  - Simple: claude-haiku-3-5, claude-haiku-3
  - Large: claude-sonnet-4, claude-sonnet-3-7, claude-opus-4
```

---

### B. Workflow-Specific Configuration (6 Workflows)

#### **Workflows Configurable:**

| Workflow | Icon | Available Parameters |
|----------|------|---------------------|
| Requirement Parsing | 📋 | All tuning params + model override |
| Requirement Scoring | 📊 | All tuning params + model override |
| Test Case Generation | ⚙️ | All tuning params + model override |
| DeepEval Evaluation | 🔬 | Limited (managed by eval-service) |
| Smart Helper (Chatbot) | 💬 | All tuning params + model override |
| Intent Classification | 🎯 | All tuning params + model override |

#### **Tuning Parameters Available Per Workflow:**

```
WORKFLOW TUNING (in Advanced Drawer):
├─ Temperature              ✅ 0.0 - 1.0 (controls randomness)
├─ Max Tokens              ✅ Integer (max output length)
├─ Timeout (ms)            ✅ Integer (request timeout)
├─ Top P                   ✅ 0.0 - 1.0 (nucleus sampling)
├─ Frequency Penalty       ✅ 0.0 - 2.0
├─ Presence Penalty        ✅ 0.0 - 2.0
├─ Response Mode           ✅ schema / json / text
├─ Streaming               ✅ Toggle
├─ Retry Count             ✅ Integer
├─ Budget Ceiling (USD)    ✅ Float (max cost per call)
└─ Logging Enabled         ✅ Toggle

WORKFLOW OVERRIDES:
├─ Primary Model Override  ✅ Optional override (inherits global if not set)
└─ Fallback Model Override ✅ Optional override (inherits global if not set)
```

#### **Defaults by Workflow:**

```
Requirement Parsing:
  - Temperature: 0.1, MaxTokens: 1024, Timeout: 15s, TopP: 1.0
  - ResponseMode: schema, Streaming: false, RetryCount: 2
  - BudgetCeiling: $0.05, LoggingEnabled: true

Requirement Scoring:
  - Temperature: 0.1, MaxTokens: 1200, Timeout: 20s, TopP: 1.0
  - ResponseMode: schema, Streaming: false, RetryCount: 2
  - BudgetCeiling: $0.05, LoggingEnabled: true

Test Case Generation:
  - Temperature: 0.3, MaxTokens: 4096, Timeout: 60s, TopP: 1.0
  - ResponseMode: json, Streaming: false, RetryCount: 2
  - BudgetCeiling: $0.10, LoggingEnabled: true

DeepEval Evaluation:
  - Temperature: 0.0, MaxTokens: 1024, Timeout: 30s, TopP: 1.0
  - ResponseMode: schema, Streaming: false, RetryCount: 1
  - BudgetCeiling: $0.05, LoggingEnabled: true

Smart Helper:
  - Temperature: 0.5, MaxTokens: 2048, Timeout: 30s, TopP: 1.0
  - ResponseMode: text, Streaming: true, RetryCount: 2
  - BudgetCeiling: $0.08, LoggingEnabled: true

Intent Classification:
  - Temperature: 0.2, MaxTokens: 256, Timeout: 10s, TopP: 1.0
  - ResponseMode: json, Streaming: false, RetryCount: 1
  - BudgetCeiling: $0.01, LoggingEnabled: true
```

### C. Additional Features in Orchestration Page

```
✅ Test Connection Button
   - Tests PRIMARY provider connectivity
   - Tests FALLBACK provider connectivity
   - Shows success/error/partial status

✅ Cost Posture Analysis
   - Calculates total budget ceiling across workflows
   - Categorizes as Low/Moderate/High

✅ Guardrail Stats Bar
   - Total retry count across workflows
   - Schema/JSON mode enforcement count

✅ Credential Status Banner
   - Shows which providers are connected
   - Indicates if API keys are configured

✅ Reset to Defaults
   - Option to reset all settings to factory defaults
```

---

## 2. PARAMETERS IN .ENV & DOCKER-COMPOSE.YML 📋

### LLM Provider Configuration (from .env and docker-compose.yml)

```
GLOBAL PROVIDER SETUP:
├─ PRIMARY_PROVIDER              = "openai"
├─ PRIMARY_API_KEY              = "sk-proj-..."
├─ PRIMARY_MODEL_SIMPLE          = "gpt-4o-mini"
├─ PRIMARY_MODEL_LARGE           = "gpt-4o"
├─ FALLBACK_PROVIDER             = "groq"
├─ FALLBACK_API_KEY              = "gsk_..."
├─ FALLBACK_MODEL_SIMPLE         = "llama-3.1-8b-instant"
└─ FALLBACK_MODEL_LARGE          = "llama-3.3-70b-versatile"

TOTAL: 8 PARAMETERS
```

### LLM Tuning Configuration (from .env and docker-compose.yml)

#### **Workflow-Specific Parameters:**

```
REQUIREMENT PARSING:
├─ LLM_REQUIREMENT_PARSING_TEMPERATURE       = 0.1
├─ LLM_REQUIREMENT_PARSING_MAX_TOKENS        = 1024
├─ LLM_REQUIREMENT_PARSING_TIMEOUT_MS        = 15000
├─ LLM_PARSING_TEMPERATURE (legacy)          = 0.1
├─ LLM_PARSING_MAX_TOKENS (legacy)           = 1024
└─ LLM_PARSING_TIMEOUT_MS (legacy)           = 15000

TEST CASE GENERATION:
├─ LLM_TEST_CASE_GENERATION_TEMPERATURE     = 0.3
├─ LLM_TEST_CASE_GENERATION_MAX_TOKENS      = 4096
├─ LLM_TEST_CASE_GENERATION_TIMEOUT_MS      = 60000
├─ LLM_GENERATION_TEMPERATURE (legacy)      = 0.3
├─ LLM_GENERATION_MAX_TOKENS (legacy)       = 4096
└─ LLM_GENERATION_TIMEOUT_MS (legacy)       = 60000

SMART HELPER (CHATBOT):
├─ LLM_SMART_HELPER_TEMPERATURE             = 0.5
├─ LLM_SMART_HELPER_MAX_TOKENS              = 2048
├─ LLM_SMART_HELPER_TIMEOUT_MS              = 30000
├─ LLM_CHATBOT_TEMPERATURE (legacy)         = 0.5
├─ LLM_CHATBOT_MAX_TOKENS (legacy)          = 2048
└─ LLM_CHATBOT_TIMEOUT_MS (legacy)          = 30000

INTENT CLASSIFICATION:
├─ LLM_INTENT_CLASSIFICATION_TEMPERATURE    = 0.2
├─ LLM_INTENT_CLASSIFICATION_MAX_TOKENS     = 256
├─ LLM_INTENT_CLASSIFICATION_TIMEOUT_MS     = 10000
├─ LLM_INTENT_TEMPERATURE (legacy)          = 0.2
├─ LLM_INTENT_MAX_TOKENS (legacy)           = 256
└─ LLM_INTENT_TIMEOUT_MS (legacy)           = 10000

GLOBAL RESILIENCE:
├─ LLM_MAX_CONCURRENCY                      = 5
├─ LLM_RETRY_COUNT                          = 3
├─ LLM_RETRY_BACKOFF_BASE_MS                = 1500
├─ LLM_CACHE_ENABLED                        = "true"
└─ LLM_CACHE_TTL_MS                         = 86400000

TOTAL: 32 PARAMETERS (including legacy)
```

---

## 3. PARAMETERS MISSING FROM LLM ORCHESTRATION PAGE ⚠️

### Critical Gaps (Must Add)

```
API KEY MANAGEMENT:
❌ PRIMARY_API_KEY          - Not configurable in Orchestration page!
                            - Currently relies on .env values
                            - Should be in a separate "API Credentials" tab

❌ FALLBACK_API_KEY         - Not configurable in Orchestration page!
                            - Currently relies on .env values
                            - Should be in a separate "API Credentials" tab

NOTE: The page shows a "CredentialStatusBanner" which displays if keys
      are configured, but there's NO UI to actually SET them!
```

### Missing Advanced Tuning Parameters

```
❌ LLM_MAX_CONCURRENCY      - Not in Orchestration page
                            - Global setting, not per-workflow
                            - Should be in "Global Settings" section

❌ LLM_RETRY_COUNT          - Not in Orchestration page (global)
                            - Currently per-workflow in UI, but not exposed

❌ LLM_RETRY_BACKOFF_BASE_MS - Not in Orchestration page
                            - Global setting
                            - Should be in "Global Settings" section

❌ LLM_CACHE_ENABLED        - Not in Orchestration page
                            - Global setting
                            - Should be in "Global Settings" section

❌ LLM_CACHE_TTL_MS         - Not in Orchestration page
                            - Global setting
                            - Should be in "Global Settings" section

❌ Additional Tuning Parameters:
   - Top P (in Orchestration but may not be visible)
   - Frequency Penalty (in Orchestration but may not be visible)
   - Presence Penalty (in Orchestration but may not be visible)
```

---

## 4. IMPLEMENTATION ROADMAP 🗺️

### Phase 1: Add Missing API Key Management ⭐ PRIORITY 1

**What needs to be done:**
1. Add a new "API Credentials" section/tab to LLM Orchestration page
2. Add input fields for PRIMARY_API_KEY and FALLBACK_API_KEY
3. Mask API keys (show only last 4 characters)
4. Add "Test Connection" buttons for each provider
5. Save to database (app_configs table)

**Files to Modify:**
- `/frontend/src/pages/admin/llm/LlmOrchestrationPage.tsx` - Add API Credentials tab
- `/frontend/src/pages/admin/llm/CredentialStatusBanner.tsx` - Update to show edit button
- `/backend/src/settings/settings.service.ts` - Already handles LLM settings update
- `/backend/src/settings/settings.controller.ts` - Verify endpoints exist

### Phase 2: Add Global Settings Section ⭐ PRIORITY 2

**What needs to be done:**
1. Add "Global Settings" section to Orchestration page
2. Add inputs for:
   - LLM_MAX_CONCURRENCY
   - LLM_RETRY_COUNT
   - LLM_RETRY_BACKOFF_BASE_MS
   - LLM_CACHE_ENABLED
   - LLM_CACHE_TTL_MS
3. Save to database

**Files to Modify:**
- `/frontend/src/pages/admin/llm/LlmOrchestrationPage.tsx` - Add Global Settings card
- `/backend/src/config/llm.config.ts` - Verify all params read from config

### Phase 3: Expose Advanced Tuning in UI ⭐ PRIORITY 3

**What needs to be done:**
1. Verify all tuning parameters are visible in WorkflowAdvancedDrawer
2. Add missing parameters:
   - Top P
   - Frequency Penalty
   - Presence Penalty
3. Ensure all 10 parameters are editable

**Files to Modify:**
- `/frontend/src/pages/admin/llm/WorkflowAdvancedDrawer.tsx` - Add missing inputs

### Phase 4: Remove from .env & docker-compose.yml ⭐ PRIORITY 4

**What needs to be done:**
1. Remove all LLM Provider env vars from .env
2. Remove all LLM Provider env vars from docker-compose.yml
3. Remove all LLM Tuning env vars from .env
4. Replace with default/placeholder values
5. Update database with initial config on first launch

**Files to Modify:**
- `/backend/.env` - Remove all LLM_* and PRIMARY_*/FALLBACK_* vars
- `/docker-compose.yml` - Remove all LLM_* and PRIMARY_*/FALLBACK_* vars
- `/backend/src/config/llm.config.ts` - Use safer defaults
- `/backend/src/main.ts` or startup logic - Initialize database with defaults on first launch

---

## 5. DETAILED PARAMETER MAPPING 📊

### What Goes Where

| Parameter | Currently In | Should Be In | Storage | Status |
|-----------|--------------|--------------|---------|--------|
| PRIMARY_PROVIDER | .env | Orchestration → API Credentials tab | DB | ⚠️ Missing UI |
| PRIMARY_API_KEY | .env | Orchestration → API Credentials tab | DB (encrypted) | ⚠️ Missing UI |
| PRIMARY_MODEL_SIMPLE | .env | Orchestration → Default Routing | DB | ✅ Exists |
| PRIMARY_MODEL_LARGE | .env | Orchestration → Default Routing | DB | ✅ Exists |
| FALLBACK_PROVIDER | .env | Orchestration → API Credentials tab | DB | ⚠️ Missing UI |
| FALLBACK_API_KEY | .env | Orchestration → API Credentials tab | DB (encrypted) | ⚠️ Missing UI |
| FALLBACK_MODEL_SIMPLE | .env | Orchestration → Default Routing | DB | ✅ Exists |
| FALLBACK_MODEL_LARGE | .env | Orchestration → Default Routing | DB | ✅ Exists |
| LLM_*_TEMPERATURE | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_*_MAX_TOKENS | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_*_TIMEOUT_MS | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_*_TOP_P | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_*_FREQUENCY_PENALTY | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_*_PRESENCE_PENALTY | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_MAX_CONCURRENCY | .env | Orchestration → Global Settings | DB | ⚠️ Missing UI |
| LLM_RETRY_COUNT | .env | Orchestration → Workflow Advanced | DB | ✅ Exists |
| LLM_RETRY_BACKOFF_BASE_MS | .env | Orchestration → Global Settings | DB | ⚠️ Missing UI |
| LLM_CACHE_ENABLED | .env | Orchestration → Global Settings | DB | ⚠️ Missing UI |
| LLM_CACHE_TTL_MS | .env | Orchestration → Global Settings | DB | ⚠️ Missing UI |

---

## 6. DATABASE INITIALIZATION 🗄️

**On First Launch (if no config exists):**

```typescript
// Bootstrap default config
async initializeDefaultLlmConfig() {
  const exists = await this.configRepository.findOne({
    where: { key: 'llm_settings' }
  });
  
  if (!exists) {
    // Create default from llmConfig()
    const defaultConfig = {
      primary: {
        provider: 'groq',
        apiKey: '', // Empty until user sets in UI
        simpleModel: 'llama-3.1-8b-instant',
        largeModel: 'llama-3.3-70b-versatile'
      },
      fallback: {
        provider: 'openai',
        apiKey: '', // Empty until user sets in UI
        simpleModel: 'gpt-4o-mini',
        largeModel: 'gpt-4o'
      },
      // ... all workflow defaults
    };
    
    await this.configRepository.save({
      key: 'llm_settings',
      value: defaultConfig,
      description: 'LLM provider and tuning configuration'
    });
  }
}
```

---

## 7. SUMMARY OF CHANGES

### .env File Changes

```diff
# REMOVE THESE:
- PRIMARY_PROVIDER
- PRIMARY_API_KEY
- PRIMARY_MODEL_SIMPLE
- PRIMARY_MODEL_LARGE
- FALLBACK_PROVIDER
- FALLBACK_API_KEY
- FALLBACK_MODEL_SIMPLE
- FALLBACK_MODEL_LARGE
- LLM_PARSING_TEMPERATURE
- LLM_PARSING_MAX_TOKENS
- LLM_PARSING_TIMEOUT_MS
- LLM_GENERATION_TEMPERATURE
- LLM_GENERATION_MAX_TOKENS
- LLM_GENERATION_TIMEOUT_MS
- LLM_CHATBOT_TEMPERATURE
- LLM_CHATBOT_MAX_TOKENS
- LLM_CHATBOT_TIMEOUT_MS
- LLM_INTENT_TEMPERATURE
- LLM_INTENT_MAX_TOKENS
- LLM_INTENT_TIMEOUT_MS
- LLM_MAX_CONCURRENCY
- LLM_RETRY_COUNT
- LLM_RETRY_BACKOFF_BASE_MS
- LLM_CACHE_ENABLED
- LLM_CACHE_TTL_MS

# KEEP THESE (non-configurable):
+ DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
+ REDIS_HOST, REDIS_PORT
+ JWT_SECRET, AES_ENCRYPTION_KEY
+ NODE_ENV, PORT, CORS_ORIGIN
```

### docker-compose.yml Changes

Same as above - remove all LLM_* and PRIMARY_*/FALLBACK_* env vars from backend service.

### Frontend Changes

```
NEW FILES:
- CredentialsSection.tsx (or extend CredentialStatusBanner.tsx)
- GlobalSettingsSection.tsx

MODIFIED FILES:
- LlmOrchestrationPage.tsx (add 2 new sections/tabs)
- WorkflowAdvancedDrawer.tsx (expose all tuning params if hidden)
```

### Backend Changes

```
VERIFY:
- SettingsService.updateLlmSettings() - handles updates ✅
- SettingsService.getResolvedApiKey() - returns real API keys ✅
- SettingsService.testLlmConnection() - tests providers ✅
- AppConfig entity - stores JSONB ✅

ADD:
- initializeDefaultLlmConfig() on startup
```

---

## 8. ROLLOUT CHECKLIST

- [ ] **Phase 1**: Add API Credentials section to Orchestration page
  - [ ] Create CredentialsSection component
  - [ ] Add input fields for PRIMARY_API_KEY, FALLBACK_API_KEY
  - [ ] Add Test Connection buttons
  - [ ] Connect to backend API
  - [ ] Test masking/encryption

- [ ] **Phase 2**: Add Global Settings section
  - [ ] Create GlobalSettingsSection component
  - [ ] Add inputs for concurrency, retry, cache settings
  - [ ] Connect to backend API

- [ ] **Phase 3**: Verify Advanced Tuning visibility
  - [ ] Audit WorkflowAdvancedDrawer for all 10 params
  - [ ] Add missing parameters if any
  - [ ] Test save/load

- [ ] **Phase 4**: Clean up .env & docker-compose.yml
  - [ ] Remove LLM_* vars from .env
  - [ ] Remove LLM_* vars from docker-compose.yml
  - [ ] Update backend/.env.example
  - [ ] Add startup initialization for DB defaults
  - [ ] Test first launch without .env LLM vars

- [ ] **Testing**:
  - [ ] Full end-to-end: Set all configs → Save → Reload app → Verify loaded
  - [ ] API key masking works correctly
  - [ ] Test connection works for all providers
  - [ ] Workflow overrides work
  - [ ] Reset to defaults works

---

## Conclusion

**Current State:** LLM Orchestration page is 70% complete. API keys and global settings are missing from UI.

**Solution:** Add 2 sections + update .env/docker-compose.yml

**Timeline:** 2-3 weeks (all 4 phases)

**Priority:** Phase 1 (API Credentials) = CRITICAL for production use
