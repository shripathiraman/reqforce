# Setup Screen Implementation Guide

## Overview

This document provides UI/UX recommendations for moving environment variables to a setup configuration screen.

---

## Recommended Setup Screen Structure

### Screen Flow

```
┌──────────────────────────────────────────┐
│     Initial Setup Wizard (On First Login) │
└──────────────────────────────────────────┘
           ↓
    ┌─────────────────┐
    │ 1. LLM Provider │ (Primary & Fallback)
    │    Setup        │
    └─────────────────┘
           ↓
    ┌─────────────────┐
    │ 2. Budget &     │ (Monthly limit, allocation)
    │    Cost Control │
    └─────────────────┘
           ↓
    ┌─────────────────┐
    │ 3. Jira         │ (Integration credentials)
    │    Integration  │
    └─────────────────┘
           ↓
    ┌─────────────────┐
    │ 4. Advanced     │ (Optional: tuning, logging)
    │    Settings     │
    └─────────────────┘
           ↓
    ┌─────────────────┐
    │ Completion &    │
    │ Test Connection │
    └─────────────────┘
```

---

## Tab 1: LLM Provider Setup

### Primary Provider Configuration

```
╔════════════════════════════════════════════════════════════════╗
║                      LLM PROVIDER SETUP                        ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  PRIMARY PROVIDER (Required)                                   ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Provider: [Dropdown: OpenAI / Groq / Google / Anthropic] │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  API KEY (Required)                                            ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ [Text Input - Password Type]                             │ ║
║  │ ℹ️  Shows: ****...k***                                   │ ║
║  │ □ Show as masked when saved                             │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  MODEL SELECTION                                               ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Simple Tasks:    [Dropdown: gpt-4o-mini / llama-3.1-8b]  │ ║
║  │ Complex Tasks:   [Dropdown: gpt-4o / llama-3.3-70b]      │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  [✓] Test Connection [⟲] Retry [❌] Clear                      ║
║  Status: ✅ Connected to OpenAI successfully                  ║
║                                                                ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  FALLBACK PROVIDER (Optional)                                  ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Provider: [Dropdown: Groq / OpenAI / Google...]          │ ║
║  │ API Key:  [Text Input - Password Type]                   │ ║
║  │                                                           │ ║
║  │ Model (Simple):  [Dropdown]                             │ ║
║  │ Model (Complex): [Dropdown]                             │ ║
║  │                                                           │ ║
║  │ [✓] Test Connection                                      │ ║
║  │ Status: ⚠️  Not configured (optional)                   │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
╠════════════════════════════════════════════════════════════════╣
║ [← Back] [Next →] [Save Draft]                                 ║
╚════════════════════════════════════════════════════════════════╝
```

### Data Structure

```typescript
interface LLMSetupInput {
  primary: {
    provider: 'openai' | 'groq' | 'google' | 'anthropic';
    apiKey: string;
    simpleModel: string;
    largeModel: string;
  };
  fallback?: {
    provider: string;
    apiKey: string;
    simpleModel: string;
    largeModel: string;
  };
}
```

### API Calls

```bash
# Get current config (load for editing)
GET /api/settings/llm
Response:
{
  "primary": {
    "provider": "openai",
    "apiKey": "****...k***",  // masked
    "simpleModel": "gpt-4o-mini",
    "largeModel": "gpt-4o"
  },
  "fallback": { ... }
}

# Test connection before saving
POST /api/settings/llm/test-connection
Body: { "provider": "openai", "apiKey": "sk-..." }
Response:
{
  "success": true,
  "message": "Connected to OpenAI successfully"
}

# Save configuration
PUT /api/settings/llm
Body: { "primary": {...}, "fallback": {...} }
Response: { "success": true, "data": {...} }
```

---

## Tab 2: Budget & Cost Control

### Budget Configuration

```
╔════════════════════════════════════════════════════════════════╗
║              BUDGET & COST CONTROL SETUP                       ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  MONTHLY BUDGET                                                ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Amount: [50 EUR] 💶                                       │ ║
║  │ This is your maximum monthly spend on LLM API calls.     │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  BUDGET ALLOCATION (Percentages must sum to 100%)              ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Test Case Generation:  [████████░░] 40%  [$20 / 50 EUR] │ ║
║  │ Chatbot Questions:     [████████░░] 40%  [$20 / 50 EUR] │ ║
║  │ Requirement Parsing:   [████░░░░░░] 20%  [$10 / 50 EUR] │ ║
║  │                                      ──────             │ ║
║  │                         Total:       100%  [$50 / 50]    │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  ALERT THRESHOLDS (Notify when budget % is reached)            ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ ☑ Alert at 50% ($25 EUR used)                           │ ║
║  │ ☑ Alert at 80% ($40 EUR used)                           │ ║
║  │ ☑ Alert at 95% ($47.50 EUR used)                        │ ║
║  │                                                           │ ║
║  │ Add more thresholds: [+ Add Threshold]                  │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  BEHAVIOR AT EXHAUSTION                                        ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ ◉ Fallback to cheaper provider (Groq)                   │ ║
║  │ ○ Hard stop - reject requests                           │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  CURRENT USAGE THIS MONTH                                      ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Spent: $12.50 / €10.00 (20%)                            │ ║
║  │ [████░░░░░░░░░░░░░░░░░] Remaining: €40.00             │ ║
║  │                                                           │ ║
║  │ Breakdown:                                              │ ║
║  │  • Test Generation: €5.00 (50%)                         │ ║
║  │  • Chatbot: €4.00 (40%)                                 │ ║
║  │  • Parsing: €1.00 (10%)                                 │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
╠════════════════════════════════════════════════════════════════╣
║ [← Back] [Next →] [Save Draft]                                 ║
╚════════════════════════════════════════════════════════════════╝
```

### Data Structure

```typescript
interface BudgetSetupInput {
  monthlyBudgetEuro: number;
  allocation: {
    generation: number;      // 0-100
    chatbot: number;         // 0-100
    parsing: number;         // 0-100
  };
  alertThresholds: number[]; // [50, 80, 95]
  exhaustionBehavior: 'fallback_to_groq' | 'hard_stop';
}
```

### API Calls

```bash
# Get budget config
GET /api/settings/budget
Response:
{
  "monthlyBudgetEuro": 50,
  "allocation": {"generation": 40, "chatbot": 40, "parsing": 20},
  "alertThresholds": [50, 80, 95],
  "exhaustionBehavior": "fallback_to_groq"
}

# Get usage stats
GET /api/settings/budget/usage
Response:
{
  "totalCost": 10.00,
  "limit": 50,
  "percentage": 20,
  "currency": "EUR",
  "period": "2026-05",
  "breakdown": {
    "generation": {"cost": 5.00, "percent": 50},
    "chatbot_query": {"cost": 4.00, "percent": 40},
    "parsing": {"cost": 1.00, "percent": 10}
  }
}

# Save budget settings
PUT /api/settings/budget
Body: { "monthlyBudgetEuro": 50, ... }
Response: { "success": true, "data": {...} }
```

---

## Tab 3: Jira Integration

### Jira Workspace Configuration

```
╔════════════════════════════════════════════════════════════════╗
║               JIRA INTEGRATION SETUP                           ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  JIRA WORKSPACE URL                                            ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ https://[mycompany].atlassian.net/                       │ ║
║  │ ℹ️  without trailing slash                              │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  SERVICE ACCOUNT EMAIL                                         ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ service-account@company.atlassian.net                    │ ║
║  │ ℹ️  Jira API token user account                         │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  API TOKEN (Password Type - Encrypted in DB)                  ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ [Text Input - Password]                                  │ ║
║  │ ℹ️  Shows: ****...k***  when saved                      │ ║
║  │ ? Get your token at:                                    │ ║
║  │   https://id.atlassian.com/manage-profile/security       │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  [✓] Test Connection [⟲] Retry                                ║
║  Status: ✅ Connected as John Smith                           ║
║                                                                ║
║  POLLING CONFIGURATION (Advanced)                              ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Poll Interval: [120 seconds] ⏱️                          │ ║
║  │ Look Back: [3 minutes]                                   │ ║
║  │ Max Results: [50] per poll                               │ ║
║  │ Request Timeout: [15 seconds]                            │ ║
║  │ ℹ️  Only change if you experience issues               │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
╠════════════════════════════════════════════════════════════════╣
║ [← Back] [Next →] [Save Draft]                                 ║
╚════════════════════════════════════════════════════════════════╝
```

### Data Structure

```typescript
interface JiraSetupInput {
  jiraBaseUrl: string;
  serviceAccountEmail: string;
  serviceAccountToken: string;  // encrypted in DB
  pollIntervalMs?: number;       // optional, advanced
  pollLookbackMinutes?: number;  // optional, advanced
}
```

### API Calls

```bash
# Get Jira config (masked)
GET /api/settings/jira
Response:
{
  "jiraBaseUrl": "https://mycompany.atlassian.net",
  "serviceAccountEmail": "service-account@company.atlassian.net",
  "serviceAccountToken": "****...n***",  // masked
  "isConfigured": true
}

# Test Jira connection
POST /api/settings/jira/test-connection
Body:
{
  "jiraBaseUrl": "https://mycompany.atlassian.net",
  "serviceAccountEmail": "service-account@company.atlassian.net",
  "serviceAccountToken": "ATATT..."
}
Response:
{
  "success": true,
  "message": "Connected as John Smith"
}

# Save Jira config (token gets encrypted)
PUT /api/settings/jira
Body: { "jiraBaseUrl": "...", "serviceAccountEmail": "...", "serviceAccountToken": "..." }
Response: { "success": true, "data": {...} }
```

---

## Tab 4: Advanced Settings

### Advanced Configuration (Optional)

```
╔════════════════════════════════════════════════════════════════╗
║                  ADVANCED SETTINGS                             ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  🔧 LLM TUNING (Expert Users Only)                             ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │                                                           │ ║
║  │ REQUIREMENT PARSING                                      │ ║
║  │ ├─ Temperature: [0.1] (0.0 = deterministic, 1.0 = random)║
║  │ ├─ Max Tokens: [1024]                                    │ ║
║  │ └─ Timeout: [15000] ms                                   │ ║
║  │                                                           │ ║
║  │ TEST CASE GENERATION                                     │ ║
║  │ ├─ Temperature: [0.3]                                    │ ║
║  │ ├─ Max Tokens: [4096]                                    │ ║
║  │ └─ Timeout: [60000] ms                                   │ ║
║  │                                                           │ ║
║  │ CHATBOT / SMART HELPER                                   │ ║
║  │ ├─ Temperature: [0.5]                                    │ ║
║  │ ├─ Max Tokens: [2048]                                    │ ║
║  │ └─ Timeout: [30000] ms                                   │ ║
║  │                                                           │ ║
║  │ [↺ Reset to Defaults]                                    │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  ⚙️  PERFORMANCE & RESILIENCE                                  ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Max Concurrent Requests: [5]                             │ ║
║  │ Retry Count: [3]                                         │ ║
║  │ Retry Backoff: [1500] ms                                 │ ║
║  │ ℹ️  Higher values = slower but more reliable            │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  📊 OBSERVABILITY                                              ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ Log Level: [debug] ▾                                     │ ║
║  │ Database Query Logging: ☑ Enabled                        │ ║
║  │ LLM Cache: ☑ Enabled                                     │ ║
║  │ Cache TTL: [86400000] ms (24 hours)                      │ ║
║  │ ℹ️  Disable logging in production for performance      │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
╠════════════════════════════════════════════════════════════════╣
║ [← Back] [Review] [Save Draft]                                 ║
╚════════════════════════════════════════════════════════════════╝
```

---

## Tab 5: Review & Complete

### Setup Summary

```
╔════════════════════════════════════════════════════════════════╗
║              SETUP COMPLETE - REVIEW & CONFIRM                 ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  ✅ LLM PROVIDER SETUP                                          ║
║  ├─ Primary: OpenAI (gpt-4o-mini / gpt-4o)                    ║
║  └─ Fallback: Groq (llama-3.1-8b / llama-3.3-70b)             ║
║                                                                ║
║  ✅ BUDGET CONFIGURATION                                       ║
║  ├─ Monthly Limit: €50                                         ║
║  ├─ Allocation: Gen(40%) Chat(40%) Parse(20%)                 ║
║  └─ Thresholds: 50%, 80%, 95%                                  ║
║                                                                ║
║  ✅ JIRA INTEGRATION                                            ║
║  ├─ Workspace: https://mycompany.atlassian.net               ║
║  └─ Status: Connected ✓                                        ║
║                                                                ║
║  ✅ ADVANCED SETTINGS                                          ║
║  └─ Using defaults (customizable later)                       ║
║                                                                ║
║  [Edit Configuration]  [Run Full Test Suite]                  ║
║                                                                ║
║  Test Results:                                                 ║
║  ┌──────────────────────────────────────────────────────────┐ ║
║  │ ✅ OpenAI API:       Connected                            │ ║
║  │ ✅ Groq API:         Connected                            │ ║
║  │ ✅ Jira Instance:    Connected as John Smith             │ ║
║  │ ✅ Database:         Connected (app_configs table)       │ ║
║  │ ✅ Redis Cache:      Connected                            │ ║
║  └──────────────────────────────────────────────────────────┘ ║
║                                                                ║
║  Ready to proceed? All systems operational.                   ║
║                                                                ║
╠════════════════════════════════════════════════════════════════╣
║                    [← Back] [Complete Setup →]                 ║
╚════════════════════════════════════════════════════════════════╝
```

---

## Implementation Checklist

### Frontend Components Needed

- [ ] `SetupWizard.tsx` - Main wizard wrapper with step management
- [ ] `LLMProviderSetup.tsx` - Provider/model selection + API key input
- [ ] `BudgetSetup.tsx` - Budget amount, allocation sliders, thresholds
- [ ] `JiraSetup.tsx` - Jira credentials form
- [ ] `AdvancedSetup.tsx` - Tuning parameters (collapsible)
- [ ] `SetupReview.tsx` - Summary and test results
- [ ] `SettingForm.tsx` - Reusable form component with validation
- [ ] `TestConnectionButton.tsx` - Test button with loading state
- [ ] `ValidationError.tsx` - Error display component

### Backend Endpoints to Verify

- [x] `GET /api/settings/llm` - Fetch LLM config
- [x] `PUT /api/settings/llm` - Update LLM config
- [x] `POST /api/settings/llm/test-connection` - Test provider
- [x] `GET /api/settings/budget` - Fetch budget config
- [x] `PUT /api/settings/budget` - Update budget
- [x] `GET /api/settings/budget/usage` - Get usage stats
- [x] `GET /api/settings/jira` - Fetch Jira config
- [x] `PUT /api/settings/jira` - Update Jira config
- [x] `POST /api/settings/jira/test-connection` - Test Jira
- [x] `GET /api/settings/providers` - Get provider statuses

### Validation Rules

```typescript
const validationRules = {
  llm: {
    provider: { required: true, enum: ['openai', 'groq', 'google', 'anthropic'] },
    apiKey: { required: true, minLength: 10 },
    simpleModel: { required: true, minLength: 1 },
    largeModel: { required: true, minLength: 1 },
  },
  budget: {
    monthlyBudgetEuro: { required: true, min: 0, max: 1000 },
    allocation: {
      generation: { required: true, min: 0, max: 100 },
      chatbot: { required: true, min: 0, max: 100 },
      parsing: { required: true, min: 0, max: 100 },
      // Must sum to 100
      validate: (obj) => obj.generation + obj.chatbot + obj.parsing === 100,
    },
  },
  jira: {
    jiraBaseUrl: { required: true, pattern: /^https:\/\/.+\.atlassian\.net$/ },
    serviceAccountEmail: { required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    serviceAccountToken: { required: true, minLength: 10 },
  },
};
```

### UX Best Practices

1. **Progress Indication**: Show which step user is on (1/5)
2. **Unsaved Changes**: Warn before leaving with unsaved changes
3. **Error Handling**: Show clear, actionable error messages
4. **API Key Security**: Use password input type, mask in responses
5. **Test Before Save**: Allow testing connections before saving
6. **Loading States**: Show spinners during API calls
7. **Success Feedback**: Confirm successful saves with toast notifications
8. **Accessibility**: Full keyboard navigation, screen reader support

---

## Security Recommendations

1. ✅ **API Keys**: Always mask in UI, show only last 4 characters
2. ✅ **Encrypted Storage**: Jira tokens encrypted with AES-256-GCM (already implemented)
3. ✅ **HTTPS Only**: All API calls over HTTPS
4. ✅ **Audit Logging**: Log who changed what and when (already implemented via `updatedBy`)
5. ✅ **CORS Protection**: Validate `CORS_ORIGIN` setting
6. ❌ **JWT Secret**: Never expose in UI, never allow runtime changes
7. ❌ **Database Credentials**: Never expose in UI, only at deployment time

---

## Rollout Plan

### Week 1: Backend API Review
- [ ] Verify all endpoints are implemented
- [ ] Add missing validation
- [ ] Test all scenarios (success, error, edge cases)

### Week 2: Frontend Components
- [ ] Build basic form components
- [ ] Implement validation
- [ ] Connect to existing API endpoints

### Week 3: Setup Wizard
- [ ] Integrate components into wizard
- [ ] Add progress tracking
- [ ] Implement save/draft functionality

### Week 4: Testing & Refinement
- [ ] QA testing
- [ ] Performance testing
- [ ] Security review
- [ ] Deploy to staging

### Week 5: Production Rollout
- [ ] Enable setup wizard on first login
- [ ] Monitor for issues
- [ ] Gather user feedback

---

## Files to Update

```
Frontend:
├── src/pages/Setup/
│   ├── SetupWizard.tsx (main wrapper)
│   ├── LLMProviderSetup.tsx
│   ├── BudgetSetup.tsx
│   ├── JiraSetup.tsx
│   ├── AdvancedSetup.tsx
│   ├── SetupReview.tsx
│   └── hooks/
│       ├── useSetupWizard.ts
│       └── useSettings.ts
├── components/
│   ├── SettingForm.tsx
│   ├── TestConnectionButton.tsx
│   └── ValidationError.tsx
└── types/
    └── settings.types.ts

Backend (likely already done):
├── src/settings/
│   ├── settings.controller.ts
│   ├── settings.service.ts
│   └── dto/
│       ├── update-llm-settings.dto.ts
│       ├── update-budget-settings.dto.ts
│       └── update-jira-config.dto.ts
└── src/config/
    ├── entities/app-config.entity.ts
    └── config.module.ts
```

---

## Summary

The backend infrastructure for runtime configuration is **already complete and well-implemented**. The main work is building an elegant **frontend Setup Wizard** that exposes these endpoints to end users in a guided, step-by-step manner.

**Key Advantages:**
- ✅ Database-driven configuration (no rebuilding needed)
- ✅ API key masking and encryption
- ✅ Audit trail of changes (updatedBy)
- ✅ Test connection validation
- ✅ Flexible JSONB schema for future parameters

**Next Actions:**
1. Review the analysis document (`ENV_AND_DOCKER_COMPOSE_ANALYSIS.md`)
2. Plan frontend implementation using this guide
3. Create UI mockups in your design tool
4. Implement components
5. Test end-to-end setup flow
