# Environment & Docker Compose Configuration Analysis

## Executive Summary

Your application uses a **two-tier configuration approach**:
1. **.env files** - Static configuration loaded at startup (Docker & development)
2. **docker-compose.yml** - Docker service orchestration with inline environment variables
3. **Database (AppConfig table)** - Runtime configuration overrides

The application has **already implemented a database-driven settings system** for some parameters via the `SettingsService` and `app_configs` table. This analysis identifies which parameters should be moved to a setup UI screen.

---

## 1. WHERE .ENV FILES ARE USED

### Backend (.env)

**Location:** `/backend/.env`

**Loading Mechanism:**
- Loaded by NestJS `ConfigModule` in `src/config/config.module.ts`
- Configuration is registered via 6 separate config modules:
  - `databaseConfig()` 
  - `redisConfig()`
  - `jwtConfig()`
  - `jiraConfig()`
  - `llmConfig()`
  - `budgetConfig()`

**Access Pattern:**
```typescript
// Via ConfigService
this.configService.get<string>('database.host')
this.configService.get<number>('jwt.accessExpiry')
```

### Frontend (.env.development & .env.production)

**Locations:**
- `/frontend/.env.development`
- `/frontend/.env.production`

**Current Variables:**
- `VITE_API_BASE_URL` - API endpoint
- `VITE_SOCKET_URL` - WebSocket endpoint
- `VITE_APP_NAME` - Application name

**Loading Mechanism:**
- Vite build-time variables
- Injected into the bundle during build
- **Note:** Cannot be changed at runtime without rebuilding

---

## 2. WHERE DOCKER-COMPOSE.YML SETS ENVIRONMENT

### docker-compose.yml Structure

The docker-compose file defines 4 services, each with environment configurations:

#### Backend Service (Port 3000)
**Environment Variables Set:**
- Application: `NODE_ENV`, `PORT`, `CORS_ORIGIN`
- Database: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_MAX_CONNECTIONS`
- Redis: `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`
- JWT: `JWT_SECRET`, `JWT_ACCESS_EXPIRY`, `JWT_REFRESH_EXPIRY`
- Encryption: `AES_ENCRYPTION_KEY`
- LLM Providers: `PRIMARY_PROVIDER`, `FALLBACK_PROVIDER`, `PRIMARY_API_KEY`, `FALLBACK_API_KEY`
- LLM Models: `PRIMARY_MODEL_SIMPLE`, `PRIMARY_MODEL_LARGE`, `FALLBACK_MODEL_SIMPLE`, `FALLBACK_MODEL_LARGE`
- LLM Tuning: `LLM_PARSING_TEMPERATURE`, `LLM_PARSING_MAX_TOKENS`, `LLM_PARSING_TIMEOUT_MS`, etc.
- Other: `LLM_MAX_CONCURRENCY`, `LLM_RETRY_COUNT`, `DB_QUERY_LOGGING`, `LLM_CACHE_ENABLED`, `LLM_CACHE_TTL_MS`

#### Redis Service (Port 6379)
- Standard Redis configuration
- No environment variables (uses defaults)

#### Eval Service (Port 8100)
- `DEEPEVAL_ENABLED` - Feature flag
- `DEEPEVAL_MODEL` - Model selection

#### Frontend Service (Port 5173)
- `VITE_API_BASE_URL` - Runtime API URL override

---

## 3. CONFIGURATION FLOW DIAGRAM

```
┌─────────────────────────────────────────────────────────┐
│                  CONFIG HIERARCHY                       │
└─────────────────────────────────────────────────────────┘

1. DEFAULT VALUES (hardcoded in config modules)
   ↓
2. .ENV FILE VALUES (overrides defaults)
   ↓
3. DOCKER-COMPOSE INLINE VALUES (overrides .env)
   ↓
4. DATABASE OVERRIDES (AppConfig table)
   ↑ Via SettingsService.updateLlmSettings()
   ↑ Via SettingsService.updateBudgetSettings()
   ↑ Via SettingsService.updateJiraWorkspaceConfig()
   ↑ Via SettingsService.updateFeatureFlags()
```

---

## 4. PARAMETERS USAGE IN CODE

### Database Configuration
**Files:** `src/config/database.config.ts`, `src/app.module.ts`

| Parameter | Type | Current Source | Configurable at Runtime? |
|-----------|------|-----------------|--------------------------|
| DB_HOST | string | docker-compose, .env | ❌ No - static |
| DB_PORT | number | docker-compose, .env | ❌ No - static |
| DB_NAME | string | docker-compose, .env | ❌ No - static |
| DB_USER | string | docker-compose, .env | ❌ No - static |
| DB_PASSWORD | string | docker-compose, .env | ❌ No - static |
| DB_SSL | boolean | docker-compose, .env | ❌ No - static |
| DB_MAX_CONNECTIONS | number | docker-compose, .env | ✅ Yes - can be passed |

### Redis Configuration
**File:** `src/config/redis.config.ts`

| Parameter | Type | Current Source | Configurable at Runtime? |
|-----------|------|-----------------|--------------------------|
| REDIS_HOST | string | docker-compose, .env | ❌ No - static |
| REDIS_PORT | number | docker-compose, .env | ❌ No - static |
| REDIS_PASSWORD | string | docker-compose, .env | ❌ No - static |
| REDIS_DB | number | .env | ❌ No - static |
| REDIS_KEY_PREFIX | string | .env | ❌ No - static |
| REDIS_MAX_RETRIES | number | .env | ❌ No - static |

### JWT Configuration
**File:** `src/config/jwt.config.ts`

| Parameter | Type | Current Source | Configurable at Runtime? |
|-----------|------|-----------------|--------------------------|
| JWT_SECRET | string | docker-compose, .env | ❌ **CRITICAL** - Never at runtime |
| JWT_ACCESS_EXPIRY | number | docker-compose, .env | ❌ No - static |
| JWT_REFRESH_EXPIRY | number | docker-compose, .env | ❌ No - static |

### LLM Configuration
**File:** `src/config/llm.config.ts`

| Parameter | Type | Current Source | Configurable at Runtime? |
|-----------|------|-----------------|--------------------------|
| PRIMARY_PROVIDER | string | docker-compose, .env | ✅ **YES** - via DB |
| PRIMARY_API_KEY | string | docker-compose, .env | ✅ **YES** - via DB (masked) |
| PRIMARY_MODEL_SIMPLE | string | docker-compose, .env | ✅ **YES** - via DB |
| PRIMARY_MODEL_LARGE | string | docker-compose, .env | ✅ **YES** - via DB |
| FALLBACK_PROVIDER | string | docker-compose, .env | ✅ **YES** - via DB |
| FALLBACK_API_KEY | string | docker-compose, .env | ✅ **YES** - via DB (masked) |
| FALLBACK_MODEL_SIMPLE | string | docker-compose, .env | ✅ **YES** - via DB |
| FALLBACK_MODEL_LARGE | string | docker-compose, .env | ✅ **YES** - via DB |
| LLM_PARSING_TEMPERATURE | number | docker-compose, .env | ✅ **YES** - via DB |
| LLM_PARSING_MAX_TOKENS | number | docker-compose, .env | ✅ **YES** - via DB |
| LLM_PARSING_TIMEOUT_MS | number | docker-compose, .env | ✅ **YES** - via DB |
| LLM_GENERATION_TEMPERATURE | number | docker-compose, .env | ✅ **YES** - via DB |
| LLM_GENERATION_MAX_TOKENS | number | docker-compose, .env | ✅ **YES** - via DB |
| LLM_GENERATION_TIMEOUT_MS | number | docker-compose, .env | ✅ **YES** - via DB |
| LLM_MAX_CONCURRENCY | number | docker-compose, .env | ✅ Yes - can be passed |
| LLM_RETRY_COUNT | number | docker-compose, .env | ✅ Yes - can be passed |
| LLM_RETRY_BACKOFF_BASE_MS | number | docker-compose, .env | ✅ Yes - can be passed |

### Budget Configuration
**File:** `src/config/budget.config.ts`

| Parameter | Type | Current Source | Configurable at Runtime? |
|-----------|------|-----------------|--------------------------|
| MONTHLY_BUDGET_EURO | number | .env | ✅ **YES** - via DB |
| BUDGET_ALLOCATION_GENERATION | number | .env | ✅ **YES** - via DB |
| BUDGET_ALLOCATION_CHATBOT | number | .env | ✅ **YES** - via DB |
| BUDGET_ALLOCATION_PARSING | number | .env | ✅ **YES** - via DB |
| BUDGET_DAILY_LIMIT_* | number | .env | ✅ **YES** - via DB |
| BUDGET_ALERT_THRESHOLDS | array | .env | ✅ **YES** - via DB |
| BUDGET_EXHAUSTION_BEHAVIOR | enum | .env | ✅ **YES** - via DB |

### Jira Configuration
**File:** `src/config/jira.config.ts`

| Parameter | Type | Current Source | Configurable at Runtime? |
|-----------|------|-----------------|--------------------------|
| JIRA_BASE_URL | string | .env | ✅ **YES** - via DB (encrypted) |
| JIRA_POLL_INTERVAL_MS | number | .env | ❌ No - static |
| JIRA_POLL_LOOKBACK_MINUTES | number | .env | ❌ No - static |
| JIRA_MAX_RESULTS_PER_POLL | number | .env | ❌ No - static |
| JIRA_REQUEST_TIMEOUT_MS | number | .env | ❌ No - static |

---

## 5. RECOMMENDED PARAMETERS FOR SETUP SCREEN

### ✅ TIER 1: MUST MOVE TO SETUP (Critical & User-Managed)

These parameters are frequently changed and sensitive:

```
SETUP_SCREEN_REQUIRED = [
  // LLM Provider Credentials (CRITICAL)
  "PRIMARY_API_KEY",
  "FALLBACK_API_KEY",
  
  // LLM Model Selection (User-Managed)
  "PRIMARY_PROVIDER",
  "PRIMARY_MODEL_SIMPLE",
  "PRIMARY_MODEL_LARGE",
  "FALLBACK_PROVIDER",
  "FALLBACK_MODEL_SIMPLE",
  "FALLBACK_MODEL_LARGE",
  
  // Jira Integration (User-Managed, Encrypted)
  "JIRA_BASE_URL",
  "JIRA_SERVICE_ACCOUNT_EMAIL",    // NEW - not in .env
  "JIRA_SERVICE_ACCOUNT_TOKEN",    // NEW - not in .env
  
  // Budget Management (Organization-Specific)
  "MONTHLY_BUDGET_EURO",
  "BUDGET_ALLOCATION_GENERATION",
  "BUDGET_ALLOCATION_CHATBOT",
  "BUDGET_ALLOCATION_PARSING",
  "BUDGET_ALERT_THRESHOLDS",
  "BUDGET_EXHAUSTION_BEHAVIOR",
  
  // LLM Tuning (Workflow-Specific, Optional)
  "LLM_PARSING_TEMPERATURE",
  "LLM_PARSING_MAX_TOKENS",
  "LLM_PARSING_TIMEOUT_MS",
  "LLM_GENERATION_TEMPERATURE",
  "LLM_GENERATION_MAX_TOKENS",
  "LLM_GENERATION_TIMEOUT_MS",
  "LLM_CHATBOT_TEMPERATURE",
  "LLM_CHATBOT_MAX_TOKENS",
  "LLM_CHATBOT_TIMEOUT_MS",
  "LLM_INTENT_TEMPERATURE",
  "LLM_INTENT_MAX_TOKENS",
  "LLM_INTENT_TIMEOUT_MS",
]
```

### ⚠️ TIER 2: OPTIONAL SETUP SCREEN (Advanced)

These are less frequently changed but beneficial for advanced users:

```
ADVANCED_SETUP_OPTIONAL = [
  // Tuning & Performance
  "LLM_MAX_CONCURRENCY",
  "LLM_RETRY_COUNT",
  "LLM_RETRY_BACKOFF_BASE_MS",
  "LLM_CACHE_ENABLED",
  "LLM_CACHE_TTL_MS",
  
  // Observability
  "LOG_LEVEL",
  "OTEL_EXPORTER_TYPE",
  "DB_QUERY_LOGGING",
  
  // Jira Polling
  "JIRA_POLL_INTERVAL_MS",
  "JIRA_POLL_LOOKBACK_MINUTES",
]
```

### ❌ TIER 3: SHOULD REMAIN IN .ENV/DOCKER-COMPOSE (Static)

These are infrastructure-critical and should NOT be runtime-configurable:

```
DO_NOT_MOVE = [
  // Database (Critical infrastructure)
  "DB_HOST",           // Required at startup
  "DB_PORT",           // Required at startup
  "DB_NAME",           // Required at startup
  "DB_USER",           // Required at startup
  "DB_PASSWORD",       // Required at startup
  "DB_SSL",            // Required at startup
  "DB_MAX_CONNECTIONS", // Connection pool sizing
  
  // Redis (Critical infrastructure)
  "REDIS_HOST",        // Required at startup
  "REDIS_PORT",        // Required at startup
  "REDIS_PASSWORD",    // Required at startup
  
  // Application (Core identity)
  "NODE_ENV",          // Affects logging & behavior
  "PORT",              // Server binding
  "CORS_ORIGIN",       // Security-critical
  
  // Secrets (Infrastructure keys)
  "JWT_SECRET",        // ⚠️ CRITICAL - Changing at runtime invalidates all tokens
  "AES_ENCRYPTION_KEY", // ⚠️ CRITICAL - Changing invalidates encrypted Jira tokens
  
  // Token Expiry (Security policy)
  "JWT_ACCESS_EXPIRY",  // Security policy
  "JWT_REFRESH_EXPIRY", // Security policy
]
```

---

## 6. IMPLEMENTATION ROADMAP

### Phase 1: Immediate (Already Implemented ✅)
Current implementation via `SettingsService`:
- ✅ LLM Settings (provider, models, API keys with masking)
- ✅ Budget Settings (monthly budget, allocation, thresholds)
- ✅ Jira Workspace Config (encrypted tokens)
- ✅ Feature Flags
- ✅ Provider Status (connectivity check)

### Phase 2: Recommended (Next Steps)
1. Create a UI "Setup Wizard" screen that calls:
   - `GET /api/settings/llm` → Display current config
   - `PUT /api/settings/llm` → Update after validation
   - `POST /api/settings/test-llm-connection` → Test provider credentials
   - `GET /api/settings/budget` → Display budget
   - `PUT /api/settings/budget` → Update budget
   - `GET /api/settings/jira` → Display Jira config
   - `PUT /api/settings/jira` → Update Jira config
   - `POST /api/settings/test-jira-connection` → Test connection

2. Add UI components for:
   - LLM Provider selection dropdowns
   - API Key input fields (with masking)
   - Budget amount and allocation sliders
   - Jira credentials form
   - Test connection buttons
   - Validation & error handling

### Phase 3: Future Enhancement
1. Add more workflow-specific tuning parameters to the database schema
2. Create a "Config Import/Export" feature
3. Add audit logging for all configuration changes
4. Implement role-based access control for setup screen

---

## 7. SECURITY CONSIDERATIONS

### Sensitive Parameters (Require Encryption/Masking)
- ✅ `PRIMARY_API_KEY` - Already masked in response
- ✅ `FALLBACK_API_KEY` - Already masked in response
- ✅ `JIRA_SERVICE_ACCOUNT_TOKEN` - Already encrypted with AES-256-GCM

### Never Runtime-Configurable
- ❌ `JWT_SECRET` - Changing invalidates all active sessions
- ❌ `AES_ENCRYPTION_KEY` - Changing breaks encrypted token decryption
- ❌ `DB_PASSWORD` - Changes require connection pool restart

### Data Flow
```
User Input → Validation → Encryption (if secret) → DB Storage → Read & Decrypt (if secret) → Use in Code
```

---

## 8. EXISTING ENDPOINTS (SettingsService Integration)

### Backend already exposes these endpoints:

```typescript
// LLM Settings
GET  /api/settings/llm
PUT  /api/settings/llm
POST /api/settings/llm/test-connection

// Budget Settings
GET  /api/settings/budget
PUT  /api/settings/budget
GET  /api/settings/budget/usage

// Feature Flags
GET  /api/settings/features
PUT  /api/settings/features

// Jira Config
GET  /api/settings/jira
PUT  /api/settings/jira
POST /api/settings/jira/test-connection

// Provider Status (for credential banner)
GET  /api/settings/providers
```

---

## 9. SUMMARY TABLE: Parameter Placement

| Category | Parameter | Current | Recommended | Reason |
|----------|-----------|---------|-------------|--------|
| **LLM** | API Keys | docker-compose | Setup Screen | User credentials, sensitive |
| | Providers | docker-compose | Setup Screen | Organization choice |
| | Models | docker-compose | Setup Screen | Organization choice |
| | Temperature/Timeout | docker-compose | Setup Screen | Fine-tuning |
| **Budget** | Monthly Limit | .env | Setup Screen | Organization policy |
| | Allocation | .env | Setup Screen | Organization policy |
| | Thresholds | .env | Setup Screen | Organization policy |
| **Jira** | Base URL | .env | Setup Screen | Organization-specific |
| | Credentials | N/A | Setup Screen | User input required |
| **Database** | Host/Port | docker-compose | ❌ .env/Docker | Infrastructure |
| | Credentials | docker-compose | ❌ .env/Docker | Infrastructure |
| **JWT** | Secret | docker-compose | ❌ .env/Docker | Security-critical |
| | Expiry | docker-compose | ❌ .env/Docker | Security policy |
| **Redis** | Connection | docker-compose | ❌ .env/Docker | Infrastructure |

---

## 10. DATABASE SCHEMA (Current)

```sql
CREATE TABLE app_configs (
  key VARCHAR PRIMARY KEY,
  value JSONB,
  description VARCHAR,
  updatedBy VARCHAR,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP
);
```

**Current Entries:**
- `llm_settings` - JSONB containing provider/model/key config
- `budget_settings` - JSONB containing budget/allocation config
- `feature_flags_settings` - JSONB containing feature flags
- `jira_workspace_config` - JSONB containing encrypted Jira config

This schema is flexible and can store any configuration parameter.

---

## Conclusion

Your application is **well-designed for runtime configuration**. The `SettingsService` + `app_configs` table architecture is perfect for a setup UI. The main work is building the **frontend UI** to expose these already-implemented endpoints in a user-friendly setup wizard.

**Next Step:** Build a Setup Screen component that integrates with the existing SettingsService endpoints.
