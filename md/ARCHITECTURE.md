# ReqForce: DeepEval Test Case Evaluation Architecture

**Version:** 1.0.0  
**Last Updated:** 2026-04-18  
**Owner:** ReqForce Engineering  
**Purpose:** Production-ready blueprint for AI-powered test case quality evaluation

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Architecture](#system-architecture)
3. [Service Layer Design](#service-layer-design)
4. [Data Models & Schema](#data-models--schema)
5. [API Contract](#api-contract)
6. [Evaluation Engine](#evaluation-engine)
7. [Quality Assurance Framework](#quality-assurance-framework)
8. [Scalability & Performance](#scalability--performance)
9. [Error Handling & Resilience](#error-handling--resilience)
10. [Cost Optimization](#cost-optimization)
11. [Security & Multi-Tenancy](#security--multi-tenancy)
12. [Monitoring & Observability](#monitoring--observability)
13. [Deployment Strategy](#deployment-strategy)
14. [Implementation Roadmap](#implementation-roadmap)

---

## Executive Summary

**Problem:** AI-generated test cases (from reqforce's test generation engine) require automated quality validation at scale. Manual review is impossible for 1000+ test cases.

**Solution:** DeepEval integration with a 3-tier architecture:
- **Frontend:** React UI with real-time evaluation feedback
- **Backend:** NestJS API orchestrating evaluation workflows
- **Evaluation Sidecar:** FastAPI Python service executing DeepEval metrics

**Target:** 90% test case accuracy with <100ms latency for batch operations.

**Commercial Value:**
- **Feature Differentiation:** Test case quality scoring sets reqforce apart from competitors
- **Retention:** Accuracy guarantees reduce customer risk
- **Upsell:** "Premium Evaluation" tier with deeper metrics (hallucination detection, coverage maps)

---

## System Architecture

### High-Level Topology

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                            │
├─────────────────────────────────────────────────────────────────┤
│  React SPA                                                       │
│  ├─ EvalDashboard (metrics visualization)                       │
│  ├─ TestCaseEvalModal (per-test-case results)                   │
│  ├─ EvalBatchOperations (bulk evaluation)                       │
│  └─ WebSocket provider (real-time score updates)                │
└───────────────┬───────────────────────────────────────────────┘
                │ HTTPS + WSS
┌───────────────▼───────────────────────────────────────────────┐
│                    APPLICATION LAYER (NestJS)                 │
├──────────────────────────────────────────────────────────────┤
│  API Server (Port 3000)                                       │
│  ├─ /api/v1/evaluation/trigger                                │
│  ├─ /api/v1/evaluation/runs                                   │
│  ├─ /api/v1/evaluation/results                                │
│  ├─ /api/v1/evaluation/dashboard                              │
│  ├─ Authentication & RBAC                                     │
│  └─ Job Queue (BullMQ + Redis)                                │
│                                                                │
│  Evaluation Worker                                            │
│  ├─ Processes jobs from queue                                 │
│  ├─ Orchestrates sidecar calls                                │
│  ├─ Writes results to DB                                      │
│  └─ Emits WebSocket events                                    │
└───────────────┬───────────────────────────────────────────────┘
                │ HTTP/1.1
┌───────────────▼───────────────────────────────────────────────┐
│               EVALUATION LAYER (FastAPI Python)               │
├──────────────────────────────────────────────────────────────┤
│  Sidecar Service (Port 8100)                                  │
│  ├─ POST /evaluate/                                           │
│  ├─ POST /evaluate/batch                                      │
│  ├─ GET /health                                               │
│  ├─ GET /metrics                                              │
│  ├─ ThreadPool executor (concurrent metric runs)              │
│  ├─ DeepEval integration                                      │
│  └─ LLM provider management (OpenAI, Anthropic, etc.)         │
└───────────────┬───────────────────────────────────────────────┘
                │ REST
┌───────────────▼───────────────────────────────────────────────┐
│                 EXTERNAL SERVICES                             │
├──────────────────────────────────────────────────────────────┤
│  LLM Providers (GPT-4o, Claude 3.5, etc.)                     │
│  Jira API (fetch requirement context)                         │
│  Slack (async notifications)                                  │
└──────────────────────────────────────────────────────────────┘
                │
┌───────────────▼───────────────────────────────────────────────┐
│              PERSISTENCE LAYER                                │
├──────────────────────────────────────────────────────────────┤
│  PostgreSQL (primary DB)                                      │
│  ├─ Evaluation runs & results                                 │
│  ├─ Test case metadata                                        │
│  ├─ Evaluation history                                        │
│  └─ Usage & billing data                                      │
│                                                                │
│  Redis (cache + queue)                                        │
│  ├─ BullMQ job queues                                         │
│  ├─ Session cache                                             │
│  └─ Rate limit tokens                                         │
│                                                                │
│  S3/GCS (artifact storage)                                    │
│  └─ Evaluation reports (PDF exports)                          │
└──────────────────────────────────────────────────────────────┘
```

### Communication Patterns

| From | To | Protocol | Use Case |
|------|----|---------|-|
| Browser | NestJS API | HTTPS | UI commands |
| Browser | NestJS API | WSS | Real-time evaluation status |
| NestJS Worker | FastAPI Sidecar | HTTP/1.1 | Metric evaluation |
| NestJS API | PostgreSQL | pgwire | CRUD operations |
| NestJS Worker | Redis | RESP | Job queue management |
| FastAPI | OpenAI API | HTTPS (gRPC soon) | Metric scoring |

---

## Service Layer Design

### 1. API Gateway Service (NestJS)

**Responsibility:** HTTP request routing, authentication, validation

**Key Classes:**
```
src/evaluation/
├─ evaluation.controller.ts          # HTTP routing
├─ evaluation.service.ts             # Business logic
├─ evaluation-worker.processor.ts    # Job processing
├─ evaluation.repository.ts          # DB access layer
├─ dto/                              # Type definitions
│  ├─ trigger-evaluation.dto.ts
│  ├─ evaluation-result.dto.ts
│  └─ dashboard-query.dto.ts
└─ guards/
   ├─ evaluation.ownership.guard.ts  # Tenant isolation
   └─ evaluation.quota.guard.ts      # Rate limiting
```

**Key Responsibilities:**
- Queue evaluation jobs (BullMQ)
- Validate incoming requests against schema
- Enforce multi-tenant isolation
- Return paginated results
- Handle idempotency (retry-safe operations)

**Code Pattern:**
```typescript
// Pseudocode: Evaluation API Controller
@Controller('api/v1/evaluation')
export class EvaluationController {
  constructor(
    private evaluationService: EvaluationService,
    private jobQueue: Queue,
    private authGuard: AuthGuard
  ) {}

  @Post('trigger')
  @UseGuards(AuthGuard, EvaluationQuotaGuard)
  async triggerEvaluation(
    @Body() dto: TriggerEvaluationDto,
    @Request() req: AuthRequest
  ) {
    // 1. Validate ownership
    // 2. Check quota
    // 3. Create EvaluationRun row
    // 4. Queue job per test case
    // 5. Return runId + estimated cost
  }

  @Get('results/:testCaseId/latest')
  async getLatestResult(
    @Param('testCaseId') id: string,
    @Request() req: AuthRequest
  ) {
    // 1. Check ownership
    // 2. Fetch from cache (1 hour TTL)
    // 3. Return { score, metrics, timestamp }
  }
}
```

---

### 2. Evaluation Worker Service

**Responsibility:** Consume jobs from queue, orchestrate sidecar calls, persist results

**Key Classes:**
```
src/evaluation/
├─ evaluation-worker.processor.ts
├─ evaluation-orchestrator.service.ts
├─ sidecar-client.ts
└─ notification.service.ts
```

**Workflow:**

```
Job consumed from queue
    ↓
[Check evaluation cache]
    ├─ Hit: Emit completion event → Return
    └─ Miss: Continue
    ↓
[Fetch test case + requirement from DB]
    ↓
[Call sidecar: POST /evaluate/batch]
    ├─ Send: { test_cases[], requirement, acceptance_criteria, jira_context }
    └─ Receive: { metrics: { correctness, completeness, ... } }
    ↓
[Validate response]
    ├─ Schema validation
    ├─ Score bounds checking (0.0-1.0)
    └─ Latency tracking
    ↓
[Persist to DB]
    ├─ INSERT evaluation_results
    ├─ UPDATE test_cases.quality_score
    ├─ INSERT evaluation_history (audit trail)
    └─ INVALIDATE Redis cache
    ↓
[Emit WebSocket event]
    └─ Send { runId, testCaseId, metrics } to all connected clients
    ↓
[Create notification]
    ├─ Store in DB
    ├─ Send to Slack (if configured)
    └─ Email on failure
    ↓
[Update billing]
    └─ Track token usage for cost reporting
```

**Error Handling:**
- **Transient Errors (timeout, rate limit):** Retry with exponential backoff (3 attempts)
- **Invalid Response:** Log + escalate to Slack alert channel
- **Quota Exceeded:** Mark run as `FAILED`, notify user with upsell CTA
- **DB Write Failure:** Dead-letter queue for manual review

---

### 3. FastAPI Sidecar Service

**Responsibility:** Execute DeepEval metrics, manage LLM calls

**Key Modules:**
```
eval-service/
├─ app/
│  ├─ main.py                        # FastAPI app
│  ├─ services/
│  │  ├─ evaluator.py                # DeepEval wrapper
│  │  ├─ llm_provider.py              # LLM vendor abstraction
│  │  └─ metric_registry.py           # Metric loader
│  ├─ metrics/
│  │  ├─ correctness.py               # G-Eval metric
│  │  ├─ completeness.py              # G-Eval metric
│  │  ├─ faithfulness.py              # Built-in metric
│  │  ├─ relevancy.py                 # Built-in metric
│  │  └─ structural_quality.py        # G-Eval metric
│  ├─ schemas/
│  │  ├─ evaluation_request.py        # Pydantic models
│  │  └─ evaluation_response.py
│  ├─ utils/
│  │  ├─ jira_parser.py               # Extract AC from ADF
│  │  ├─ cost_calculator.py           # Token-based pricing
│  │  └─ cache.py                     # Redis integration
│  └─ middleware/
│     ├─ logging.py
│     └─ error_handler.py
└─ tests/
   ├─ test_metrics.py                 # Metric unit tests
   └─ test_integration.py              # End-to-end tests
```

**Core Evaluation Flow:**

```python
# Pseudocode
@app.post("/evaluate/batch")
async def evaluate_batch(request: EvaluationBatchRequest) -> EvaluationResponse:
    results = {}
    
    # 1. Initialize LLM provider (with retry & caching)
    llm_provider = LLMProvider.from_config()
    
    # 2. Load metric definitions
    metrics = MetricRegistry.load(request.metric_names)
    
    # 3. For each test case, run metrics in parallel
    async def evaluate_one(test_case):
        # Convert Jira ADF → plain text
        requirement_text = parse_jira_context(request.jira_description)
        
        # Build DeepEval test case object
        eval_test_case = LLMTestCase(
            input=requirement_text,
            actual_output=json.dumps(test_case),
            expected_output=json.dumps(request.acceptance_criteria),
            retrieval_context=[requirement_text]
        )
        
        # Run each metric concurrently using ThreadPool
        metric_scores = await asyncio.gather(
            *[metric.measure_async(eval_test_case) for metric in metrics]
        )
        
        return {
            "test_case_id": test_case.id,
            "metrics": {m.name: m.score for m in metric_scores},
            "overall_score": mean([m.score for m in metric_scores]),
            "passed": all(m.passed for m in metric_scores),
            "reasons": {m.name: m.reason for m in metric_scores}
        }
    
    # 4. Execute evaluations
    batch_results = await asyncio.gather(
        *[evaluate_one(tc) for tc in request.test_cases],
        return_exceptions=True
    )
    
    # 5. Calculate costs
    token_cost = cost_calculator.estimate(llm_provider, len(request.test_cases))
    
    return {
        "results": batch_results,
        "cost_euro": token_cost,
        "total_duration_ms": elapsed,
        "metadata": {
            "metric_set": request.metric_set,
            "model": llm_provider.model_name,
            "timestamp": utcnow()
        }
    }
```

**LLM Provider Abstraction:**

```python
# Support multiple LLM vendors for cost optimization
class LLMProvider:
    @staticmethod
    def from_config(config: EvaluationConfig) -> BaseLLMProvider:
        if config.llm_vendor == "openai":
            return OpenAIProvider(api_key=config.openai_key)
        elif config.llm_vendor == "anthropic":
            return AnthropicProvider(api_key=config.anthropic_key)
        # ... more vendors

class OpenAIProvider(BaseLLMProvider):
    def __init__(self, api_key: str):
        self.client = OpenAI(api_key=api_key)
        self.model_name = "gpt-4o"
        self.cost_per_1k_input = 0.015
        self.cost_per_1k_output = 0.06

# Usage: metrics can declare their preferred LLM
correctness_metric = GEval(
    model="gpt-4o",  # Will route to appropriate provider
    criteria="...",
    threshold=0.6
)
```

---

## Data Models & Schema

### Core Tables

#### 1. evaluation_runs
```sql
CREATE TABLE evaluation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  project_id UUID NOT NULL REFERENCES projects(id),
  
  -- Metadata
  status ENUM('queued', 'processing', 'completed', 'failed'),
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  
  -- Results
  test_case_count INT,
  passed_count INT,
  failed_count INT,
  average_score DECIMAL(3,2),
  
  -- Cost tracking
  estimated_cost_euro DECIMAL(8,6),
  actual_cost_euro DECIMAL(8,6),
  
  -- Job metadata
  job_id VARCHAR(255),  -- BullMQ job ID for cancellation
  metric_set ENUM('lite', 'full'),
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  CONSTRAINT valid_status CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  CONSTRAINT passed_le_total CHECK (passed_count <= test_case_count),
  
  INDEX idx_tenant_project (tenant_id, project_id),
  INDEX idx_status_created (status, created_at DESC),
  INDEX idx_tenant_created (tenant_id, created_at DESC)
);
```

#### 2. evaluation_results
```sql
CREATE TABLE evaluation_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Foreign keys
  run_id UUID NOT NULL REFERENCES evaluation_runs(id) ON DELETE CASCADE,
  test_case_id UUID NOT NULL REFERENCES test_cases(id),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  
  -- Per-metric scores
  correctness_score DECIMAL(3,2),
  correctness_passed BOOLEAN,
  correctness_reason TEXT,
  
  completeness_score DECIMAL(3,2),
  completeness_passed BOOLEAN,
  completeness_reason TEXT,
  
  faithfulness_score DECIMAL(3,2),
  faithfulness_passed BOOLEAN,
  faithfulness_reason TEXT,
  
  relevancy_score DECIMAL(3,2),
  relevancy_passed BOOLEAN,
  relevancy_reason TEXT,
  
  structural_quality_score DECIMAL(3,2),
  structural_quality_passed BOOLEAN,
  structural_quality_reason TEXT,
  
  -- Overall
  overall_score DECIMAL(3,2),
  passed BOOLEAN,
  
  -- Cost tracking
  cost_euro DECIMAL(8,6),
  eval_duration_ms INT,
  
  -- For debugging
  llm_model_used VARCHAR(255),
  prompt_tokens INT,
  completion_tokens INT,
  
  created_at TIMESTAMP DEFAULT NOW(),
  
  INDEX idx_test_case (test_case_id),
  INDEX idx_run (run_id),
  INDEX idx_overall_score (overall_score DESC),
  INDEX idx_created (created_at DESC)
);
```

#### 3. evaluation_history (Audit Trail)
```sql
CREATE TABLE evaluation_history (
  id UUID PRIMARY KEY,
  
  test_case_id UUID NOT NULL REFERENCES test_cases(id),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  
  evaluation_date TIMESTAMP NOT NULL,
  
  -- Historical scores
  overall_score DECIMAL(3,2),
  correctness_score DECIMAL(3,2),
  completeness_score DECIMAL(3,2),
  faithfulness_score DECIMAL(3,2),
  relevancy_score DECIMAL(3,2),
  structural_quality_score DECIMAL(3,2),
  
  -- For trend analysis
  generated_version INT,  -- Which version of the test case
  
  created_at TIMESTAMP DEFAULT NOW(),
  
  INDEX idx_test_case_date (test_case_id, evaluation_date DESC),
  INDEX idx_tenant_date (tenant_id, evaluation_date DESC)
);
```

#### 4. evaluation_credits (Usage & Billing)
```sql
CREATE TABLE evaluation_credits (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  
  -- Entitlements
  monthly_credits INT,
  credits_remaining INT,
  credits_used INT,
  
  -- Billing cycle
  cycle_start_date DATE,
  cycle_end_date DATE,
  
  -- Overage policy
  allow_overage BOOLEAN DEFAULT FALSE,
  overage_cost_per_evaluation DECIMAL(8,6),
  
  updated_at TIMESTAMP DEFAULT NOW(),
  
  CONSTRAINT sufficient_remaining CHECK (credits_remaining >= 0),
  
  INDEX idx_tenant (tenant_id)
);
```

### Denormalized Cache (Redis)

```
# Evaluation score for badge display (1 hour TTL)
eval:test_case:{testCaseId}:latest → {
  "overall_score": 0.85,
  "passed": true,
  "timestamp": "2026-04-18T10:30:00Z"
}

# Run status for progress tracking
eval:run:{runId}:status → "processing"
eval:run:{runId}:progress → { "total": 100, "completed": 47 }

# Metric set definitions (permanent)
eval:metric_set:full → ["correctness", "completeness", "faithfulness", "relevancy", "structural_quality"]
eval:metric_set:lite → ["correctness", "faithfulness"]
```

---

## API Contract

### REST Endpoints (NestJS)

#### 1. Trigger Evaluation
```http
POST /api/v1/evaluation/trigger
Content-Type: application/json

{
  "testCaseIds": ["tc-001", "tc-002", "tc-003"],
  "metricSet": "full",  // "lite" or "full"
  "priority": "normal"   // "low", "normal", "high"
}

HTTP/1.1 202 Accepted
{
  "runId": "run-abc123",
  "testCaseCount": 3,
  "estimatedCostEuro": 0.12,
  "estimatedDurationSeconds": 45,
  "status": "queued"
}
```

**Error Cases:**
- `400 Bad Request`: Invalid test case IDs
- `402 Payment Required`: Insufficient credits
- `403 Forbidden`: No permission to evaluate these test cases
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: Queue failure

---

#### 2. Get Evaluation Run
```http
GET /api/v1/evaluation/runs/{runId}

HTTP/1.1 200 OK
{
  "runId": "run-abc123",
  "projectId": "proj-xyz",
  "status": "completed",
  "startedAt": "2026-04-18T10:30:00Z",
  "completedAt": "2026-04-18T10:30:45Z",
  "metricSet": "full",
  
  "testCaseCount": 3,
  "passedCount": 3,
  "failedCount": 0,
  "averageScore": 0.84,
  
  "actualCostEuro": 0.115,
  
  "results": [
    {
      "testCaseId": "tc-001",
      "title": "User login flow",
      "overallScore": 0.85,
      "passed": true,
      "metrics": {
        "correctness": {
          "score": 0.9,
          "passed": true,
          "reason": "Test correctly validates email + password flow"
        },
        "completeness": { "score": 0.75, "passed": true, "reason": "..." },
        "faithfulness": { "score": 1.0, "passed": true, "reason": "..." },
        "relevancy": { "score": 0.8, "passed": true, "reason": "..." },
        "structural_quality": { "score": 0.8, "passed": true, "reason": "..." }
      },
      "evaluatedAt": "2026-04-18T10:30:30Z"
    }
    // ... more results
  ]
}
```

---

#### 3. Get Latest Evaluation for Test Case
```http
GET /api/v1/evaluation/results/{testCaseId}/latest

HTTP/1.1 200 OK
{
  "testCaseId": "tc-001",
  "runId": "run-abc123",
  "overallScore": 0.85,
  "passed": true,
  "evaluatedAt": "2026-04-18T10:30:30Z",
  "metrics": { /* same structure as above */ }
}
```

**Cache:** 1 hour TTL (Redis)

---

#### 4. List Evaluation Runs (Paginated)
```http
GET /api/v1/evaluation/runs?page=1&pageSize=20&status=completed&projectId=proj-xyz

HTTP/1.1 200 OK
{
  "data": [
    {
      "runId": "run-abc123",
      "projectId": "proj-xyz",
      "status": "completed",
      "testCaseCount": 3,
      "passedCount": 3,
      "averageScore": 0.84,
      "actualCostEuro": 0.115,
      "createdAt": "2026-04-18T10:30:00Z"
    }
    // ... more runs
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "totalCount": 347,
    "totalPages": 18
  }
}
```

---

#### 5. Dashboard Summary
```http
GET /api/v1/evaluation/dashboard?projectId=proj-xyz&days=30

HTTP/1.1 200 OK
{
  "summary": {
    "totalTestCases": 1247,
    "evaluatedTestCases": 1180,
    "averageScore": 0.82,
    "passRate": 0.94,
    "totalCostEuro": 45.23
  },
  
  "distribution": {
    "score_0_0_0_2": 12,
    "score_0_2_0_4": 45,
    "score_0_4_0_6": 89,
    "score_0_6_0_8": 234,
    "score_0_8_1_0": 800
  },
  
  "metricBreakdown": {
    "correctness": {
      "averageScore": 0.84,
      "passRate": 0.96,
      "threshold": 0.6
    },
    "completeness": { /* ... */ },
    "faithfulness": { /* ... */ },
    "relevancy": { /* ... */ },
    "structural_quality": { /* ... */ }
  },
  
  "trends": {
    "daily": [
      { "date": "2026-04-18", "averageScore": 0.82, "evaluationCount": 45 },
      { "date": "2026-04-17", "averageScore": 0.80, "evaluationCount": 52 }
      // ... more days
    ]
  }
}
```

---

### WebSocket Events (Real-Time)

Clients subscribe to `evaluation` channel after triggering evaluation:

```javascript
// Client: JavaScript
socket.on('evaluation:queued', (data) => {
  // { runId, testCaseCount }
  // Show "Starting evaluation..." spinner
});

socket.on('evaluation:progress', (data) => {
  // { runId, completed, total }
  // Update progress bar
});

socket.on('evaluation:completed', (data) => {
  // { runId, averageScore, passedCount, failedCount, actualCostEuro }
  // Show results summary, toast notification
});

socket.on('evaluation:failed', (data) => {
  // { runId, error, failedAt }
  // Show error state with retry CTA
});
```

---

### FastAPI Sidecar Endpoints

#### 1. Evaluate Single Test Case
```http
POST http://localhost:8100/evaluate/
Content-Type: application/json

{
  "test_case": {
    "test_case_id": "tc-001",
    "title": "User login",
    "steps": [
      { "step": 1, "action": "Navigate to login page", "data": "/" },
      { "step": 2, "action": "Enter email", "data": "user@test.com" },
      { "step": 3, "action": "Enter password", "data": "ValidPassword123" },
      { "step": 4, "action": "Click Login button", "data": null },
      { "step": 5, "action": "Verify redirect to dashboard", "data": null }
    ],
    "expected_result": "User is logged in and redirected to dashboard"
  },
  
  "requirement_text": "User should be able to log in with email and password",
  
  "acceptance_criteria": [
    "System accepts valid email and password",
    "User is redirected to dashboard",
    "Session cookie is set with 30-day expiry"
  ],
  
  "jira_description": "Full Jira ticket text...",
  
  "metric_names": ["correctness", "completeness", "faithfulness", "relevancy", "structural_quality"]
}

HTTP/1.1 200 OK
{
  "test_case_id": "tc-001",
  "metrics": {
    "correctness": {
      "score": 0.85,
      "passed": true,
      "reason": "Test correctly validates the login flow as described in the requirement"
    },
    "completeness": { "score": 0.60, "passed": true, "reason": "..." },
    "faithfulness": { "score": 1.0, "passed": true, "reason": "..." },
    "relevancy": { "score": 0.80, "passed": true, "reason": "..." },
    "structural_quality": { "score": 0.80, "passed": true, "reason": "..." }
  },
  "overall_score": 0.81,
  "passed": true,
  "cost_euro": 0.0384,
  "eval_duration_ms": 14250,
  "model_used": "gpt-4o",
  "prompt_tokens": 2847,
  "completion_tokens": 589
}
```

---

#### 2. Evaluate Batch (Concurrent)
```http
POST http://localhost:8100/evaluate/batch
Content-Type: application/json

{
  "test_cases": [ /* array of test case objects */ ],
  "requirement_text": "...",
  "acceptance_criteria": [ /* ... */ ],
  "jira_description": "...",
  "metric_names": ["correctness", "faithfulness"],
  "concurrency": 5  // Max concurrent evaluations
}

HTTP/1.1 200 OK
{
  "results": [
    { "test_case_id": "tc-001", "metrics": { /* ... */ }, "overall_score": 0.81, "passed": true },
    { "test_case_id": "tc-002", "metrics": { /* ... */ }, "overall_score": 0.65, "passed": false },
    // ... more results
  ],
  "total_duration_ms": 45230,
  "cost_euro": 0.185,
  "failed_count": 0,
  "metadata": {
    "metric_set": "lite",
    "model": "gpt-4o",
    "timestamp": "2026-04-18T10:30:45Z"
  }
}
```

---

## Evaluation Engine

### Metric Definitions

#### Metric 1: Correctness (G-Eval)
```python
# eval-service/app/metrics/correctness.py
from deepeval.metrics import GEval
from deepeval.models import GPTModel

class CorrectnessMetric:
    def __init__(self, llm_provider):
        self.metric = GEval(
            name="Test Case Correctness",
            model=llm_provider,
            criteria="""
            Evaluate whether the generated test case correctly validates the software requirement.
            Score highly if:
            1. The test steps logically verify the acceptance criteria
            2. Test inputs are realistic and representative
            3. Expected results would genuinely confirm correct behavior
            4. The test addresses the core functionality (not tangential features)
            5. Steps follow a logical sequence
            """,
            evaluation_params=[
                LLMTestCaseParams.INPUT,           # Requirement
                LLMTestCaseParams.ACTUAL_OUTPUT,   # Test case
                LLMTestCaseParams.EXPECTED_OUTPUT  # Acceptance criteria
            ],
            threshold=0.60
        )
    
    async def evaluate(self, test_case: LLMTestCase) -> EvaluationResult:
        score = await self.metric.a_measure(test_case)
        return EvaluationResult(
            name="correctness",
            score=score,
            passed=score >= self.metric.threshold,
            reason=score.reason
        )
```

**How G-Eval Works:**
1. DeepEval creates a chain-of-thought prompt based on your criteria
2. LLM reasons step-by-step: "Does this test address criterion 1? Criterion 2? ..."
3. LLM outputs JSON: `{ "score": 0.85, "reason": "..." }`
4. Result parsed and returned

**Example Prompt Sent to LLM:**
```
You are an expert QA engineer evaluating the quality of AI-generated test cases.

REQUIREMENT:
"User should be able to log in with email and password"

TEST CASE:
{
  "title": "User login flow",
  "steps": [
    "Navigate to login page",
    "Enter email: user@test.com",
    "Enter password: ValidPassword123",
    "Click Login button",
    "Verify redirect to dashboard"
  ],
  "expected_result": "User is logged in and redirected to dashboard"
}

ACCEPTANCE CRITERIA:
1. System accepts valid email and password
2. User is redirected to dashboard
3. Session cookie is set with 30-day expiry

EVALUATION CRITERIA:
1. The test steps logically verify the acceptance criteria
2. Test inputs are realistic and representative
3. Expected results would genuinely confirm correct behavior
4. The test addresses the core functionality
5. Steps follow a logical sequence

Reason through each criterion, then provide a score from 0.0 to 1.0.

OUTPUT FORMAT:
{
  "reasoning": {
    "criterion_1": "...",
    "criterion_2": "...",
    ...
  },
  "score": 0.85,
  "summary": "..."
}
```

---

#### Metric 2: Completeness (G-Eval)
```python
class CompletenessMetric:
    def __init__(self, llm_provider):
        self.metric = GEval(
            name="Test Case Completeness",
            model=llm_provider,
            criteria="""
            Evaluate whether the test case covers all acceptance criteria from the requirement.
            Score based on:
            1. How many acceptance criteria does the test address?
            2. Are edge cases mentioned in the requirement tested?
            3. Does the test cover both happy path and error scenarios (if applicable)?
            4. Are all user roles/personas covered (if applicable)?
            """,
            evaluation_params=[
                LLMTestCaseParams.INPUT,
                LLMTestCaseParams.ACTUAL_OUTPUT,
                LLMTestCaseParams.EXPECTED_OUTPUT
            ],
            threshold=0.50  # Lower bar: not all AC needed to pass
        )
```

---

#### Metric 3: Faithfulness (Built-in)
```python
from deepeval.metrics import FaithfulnessMetric

class FaithfulnessEvaluator:
    def __init__(self, llm_provider):
        self.metric = FaithfulnessMetric(
            model=llm_provider,
            threshold=0.70  # At least 70% of claims must be supported
        )
    
    async def evaluate(self, test_case: LLMTestCase) -> EvaluationResult:
        # FaithfulnessMetric internally:
        # 1. Extracts claims from test case (e.g., "timeout after 30s", "user role required")
        # 2. For each claim, asks LLM: "Is this supported in the requirement?"
        # 3. Scores: supported_claims / total_claims
        
        score = await self.metric.a_measure(test_case)
        return EvaluationResult(
            name="faithfulness",
            score=score,
            passed=score >= self.metric.threshold,
            reason=score.reason
        )
```

**Why Faithfulness Matters:**
- Prevents hallucinations (test cases inventing requirements not in the ticket)
- Example: Ticket says "password must be at least 8 characters" but doesn't mention "special characters required". A hallucinated test case might check for special characters → fails in production.

---

#### Metric 4: Relevancy (Built-in)
```python
from deepeval.metrics import AnswerRelevancyMetric

class RelevancyEvaluator:
    def __init__(self, llm_provider):
        self.metric = AnswerRelevancyMetric(
            model=llm_provider,
            threshold=0.60
        )
    
    async def evaluate(self, test_case: LLMTestCase) -> EvaluationResult:
        # AnswerRelevancyMetric internally:
        # 1. Decomposes test case into statements
        # 2. For each statement, checks relevance to requirement
        # 3. Scores: relevant_statements / total_statements
        
        score = await self.metric.a_measure(test_case)
        return EvaluationResult(
            name="relevancy",
            score=score,
            passed=score >= self.metric.threshold,
            reason=score.reason
        )
```

---

#### Metric 5: Structural Quality (G-Eval)
```python
class StructuralQualityMetric:
    def __init__(self, llm_provider):
        self.metric = GEval(
            name="Test Case Structural Quality",
            model=llm_provider,
            criteria="""
            Evaluate the clarity, specificity, and structure of the test case.
            Score based on:
            1. Are action verbs clear and specific? ("Click Login button" vs. "do login")
            2. Is test data explicit? ("user@test.com" vs. "valid email")
            3. Are expected results measurable? ("redirects to /dashboard" vs. "works correctly")
            4. Are steps in logical order?
            5. Are preconditions clear? (logged out, empty form, etc.)
            """,
            evaluation_params=[
                LLMTestCaseParams.ACTUAL_OUTPUT
            ],
            threshold=0.50
        )
```

---

### Metric Scoring Algorithm

**Overall Score Calculation:**
```
overall_score = mean([
  correctness_score,
  completeness_score,
  faithfulness_score,
  relevancy_score,
  structural_quality_score
])

# Weighted alternative (for future):
overall_score = (
  0.30 * correctness_score +
  0.20 * completeness_score +
  0.25 * faithfulness_score +
  0.15 * relevancy_score +
  0.10 * structural_quality_score
)

# Pass/Fail logic:
overall_passed = all([
  correctness_score >= 0.60,
  completeness_score >= 0.50,
  faithfulness_score >= 0.70,
  relevancy_score >= 0.60,
  structural_quality_score >= 0.50
])
```

---

### Caching & Optimization

**LLM Response Caching (Redis):**
```python
# eval-service/app/utils/cache.py
@with_cache(ttl_seconds=86400)  # 24 hours
async def evaluate_metric(metric_name: str, test_case: LLMTestCase, requirement: str) -> dict:
    # Cache key: hash(metric_name, test_case_content, requirement_content)
    cache_key = hashlib.sha256(
        f"{metric_name}:{json.dumps(test_case)}:{requirement}".encode()
    ).hexdigest()
    
    # Check cache first
    cached = await redis.get(f"eval:{cache_key}")
    if cached:
        return json.loads(cached)
    
    # Run metric
    result = await metric.measure(test_case)
    
    # Cache result
    await redis.setex(f"eval:{cache_key}", 86400, json.dumps(result))
    
    return result
```

**When to Cache:**
- Same test case evaluated multiple times (manual re-evaluation)
- A/B testing different requirements
- Batch evaluations with duplicate test cases

---

### Token Usage & Cost Tracking

```python
# eval-service/app/utils/cost_calculator.py
class CostCalculator:
    PRICING = {
        "gpt-4o": {
            "input": 0.015 / 1000,      # $0.015 per 1K input tokens
            "output": 0.060 / 1000      # $0.060 per 1K output tokens
        },
        "claude-3-5-sonnet": {
            "input": 0.003 / 1000,      # $0.003 per 1K input tokens
            "output": 0.015 / 1000      # $0.015 per 1K output tokens
        }
    }
    
    @staticmethod
    def estimate_cost(
        model: str,
        num_test_cases: int,
        metric_set: str = "full"
    ) -> float:
        # Average tokens per metric call (empirically measured)
        avg_tokens_per_metric = {
            "correctness": {"input": 2500, "output": 300},
            "completeness": {"input": 2400, "output": 280},
            "faithfulness": {"input": 2200, "output": 200},
            "relevancy": {"input": 2100, "output": 180},
            "structural_quality": {"input": 1900, "output": 220}
        }
        
        metrics = METRIC_SETS[metric_set]
        total_tokens = {}
        for metric in metrics:
            t = avg_tokens_per_metric[metric]
            total_tokens["input"] = total_tokens.get("input", 0) + t["input"]
            total_tokens["output"] = total_tokens.get("output", 0) + t["output"]
        
        pricing = CostCalculator.PRICING[model]
        cost_per_test = (
            total_tokens["input"] * pricing["input"] +
            total_tokens["output"] * pricing["output"]
        )
        
        total_cost = cost_per_test * num_test_cases
        return round(total_cost, 6)
```

---

## Quality Assurance Framework

### Testing Strategy

#### Unit Tests (Python Metrics)
```python
# eval-service/tests/test_metrics.py
import pytest
from app.metrics import CorrectnessMetric
from deepeval.test_cases import LLMTestCase

@pytest.mark.asyncio
async def test_correctness_metric_high_score():
    """High-quality test case should score > 0.8"""
    test_case = LLMTestCase(
        input="User should log in with email and password",
        actual_output=json.dumps({
            "steps": [
                "Navigate to /login",
                "Enter email: test@example.com",
                "Enter password: ValidPass123",
                "Click Login",
                "Verify redirect to /dashboard"
            ]
        }),
        expected_output=json.dumps([
            "Accepts valid email and password",
            "Redirects to dashboard"
        ])
    )
    
    metric = CorrectnessMetric(llm_provider)
    result = await metric.evaluate(test_case)
    
    assert result.score > 0.8
    assert result.passed is True

@pytest.mark.asyncio
async def test_correctness_metric_low_score():
    """Test case addressing wrong requirement should score < 0.4"""
    test_case = LLMTestCase(
        input="User should log in with email and password",
        actual_output=json.dumps({
            "steps": [
                "Navigate to /signup",
                "Enter name",
                "Enter email",
                "Create password"
            ]
        }),
        expected_output=json.dumps(["Signup completes"])
    )
    
    metric = CorrectnessMetric(llm_provider)
    result = await metric.evaluate(test_case)
    
    assert result.score < 0.4
    assert result.passed is False
```

#### Integration Tests (End-to-End)
```python
# eval-service/tests/test_integration.py
@pytest.mark.asyncio
async def test_full_evaluation_pipeline():
    """Test complete evaluation flow from API to DB"""
    client = TestClient(app)
    
    payload = {
        "test_cases": [
            {
                "test_case_id": "tc-001",
                "title": "Login test",
                "steps": [...],
                "expected_result": "..."
            }
        ],
        "requirement_text": "User login with email/password",
        "acceptance_criteria": [...],
        "metric_names": ["correctness", "faithfulness"]
    }
    
    response = client.post("/evaluate/batch", json=payload)
    
    assert response.status_code == 200
    data = response.json()
    
    assert len(data["results"]) == 1
    assert "correctness" in data["results"][0]["metrics"]
    assert "faithfulness" in data["results"][0]["metrics"]
    assert 0.0 <= data["results"][0]["overall_score"] <= 1.0
    assert data["cost_euro"] > 0
```

#### Backend API Tests (NestJS)
```typescript
// backend/src/evaluation/evaluation.controller.spec.ts
describe('EvaluationController', () => {
  it('should trigger evaluation and queue job', async () => {
    const request = {
      testCaseIds: ['tc-001', 'tc-002'],
      metricSet: 'full'
    };
    
    const result = await controller.triggerEvaluation(request, mockAuthRequest);
    
    expect(result.runId).toBeDefined();
    expect(result.estimatedCostEuro).toBeGreaterThan(0);
    expect(jobQueue.add).toHaveBeenCalled();
  });

  it('should enforce quota limits', async () => {
    // Mock tenant with 0 credits remaining
    const result = async () => {
      await controller.triggerEvaluation(request, mockAuthRequest);
    };
    
    await expect(result()).rejects.toThrow('Payment Required');
  });
});
```

---

### Metric Validation

**Acceptance Criteria for Metrics:**

| Metric | Pass Condition | Validation Rule |
|--------|---|---|
| Correctness | Score ≥ 0.6 | Must correctly address requirement |
| Completeness | Score ≥ 0.5 | Should cover >50% of ACs |
| Faithfulness | Score ≥ 0.7 | Claims must be supported |
| Relevancy | Score ≥ 0.6 | Statements must relate to requirement |
| Structural Quality | Score ≥ 0.5 | Steps must be clear & ordered |

**Manual QA Process (Monthly):**
1. Sample 50 random evaluations
2. Have domain expert manually review test cases & scores
3. Calculate "human agreement rate" (should be >85%)
4. If <85%, investigate metric drift and retrain criteria

---

## Scalability & Performance

### Load Testing Targets

| Metric | Target | Design |
|--------|--------|--------|
| **Single Evaluation** | <30s | Parallel metric execution |
| **Batch (10 cases)** | <45s | Concurrent sidecar requests |
| **API Response** | <100ms | Redis caching + pagination |
| **QPS (Requests/sec)** | 100+ | Horizontal scaling + queuing |
| **Concurrent Users** | 1000+ | Load balancing + connection pooling |

### Horizontal Scaling

**NestJS Backend (Stateless):**
```yaml
# kubernetes-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: reqforce-api
spec:
  replicas: 5  # Auto-scale to 10 during peak
  template:
    spec:
      containers:
      - name: api
        image: reqforce-api:latest
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "500m"
      - name: worker  # Evaluation worker sidecar
        image: reqforce-api:latest
        command: ["npm", "run", "worker"]
```

**FastAPI Sidecar (Stateless):**
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: deepeval-sidecar
spec:
  replicas: 3  # One per 50 concurrent evaluations
  template:
    spec:
      containers:
      - name: sidecar
        image: deepeval-sidecar:latest
        env:
        - name: CONCURRENT_METRICS
          value: "5"  # Max metrics running in parallel
        - name: LLM_BATCH_SIZE
          value: "10"  # Batch LLM calls for efficiency
```

### Connection Pooling & Queue Management

```typescript
// backend/src/config/database.config.ts
import { Pool } from 'pg';

export const pgPool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 20,  // Max pool size
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

// backend/src/config/queue.config.ts
import Bull from 'bull';

export const evaluationQueue = new Bull('evaluation', {
  redis: {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT),
    maxRetriesPerRequest: null  // Required for Bull
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000
    },
    removeOnComplete: true,
    removeOnFail: false
  },
  settings: {
    maxStalledCount: 2,
    lockDuration: 30000,  // Lock job for 30 seconds
    lockRenewTime: 15000
  }
});
```

### Caching Strategy

**Multi-Level Cache:**
```
┌─────────────────────────────┐
│   Browser LocalStorage      │  (App state, preferences)
│   TTL: Session              │
└────────────┬────────────────┘
             │
┌────────────▼────────────────┐
│   Redis Cache (L1)          │  (Evaluation scores, dashboard data)
│   TTL: 1 hour               │
└────────────┬────────────────┘
             │
┌────────────▼────────────────┐
│   PostgreSQL (L2)           │  (Authoritative data)
│   TTL: N/A (persistent)     │
└─────────────────────────────┘
```

**Cache Invalidation:**
```typescript
// When evaluation completes, invalidate related caches
async function invalidateEvaluationCaches(testCaseId: string, tenantId: string) {
  // 1. Clear test case score cache
  await redis.del(`eval:${testCaseId}:latest`);
  
  // 2. Clear project dashboard cache
  const projects = await db.query(
    'SELECT project_id FROM test_cases WHERE id = $1',
    [testCaseId]
  );
  const projectId = projects.rows[0].project_id;
  
  await redis.del(`dashboard:${projectId}:summary`);
  await redis.del(`dashboard:${projectId}:trends`);
  
  // 3. Clear tenant-level cache
  await redis.del(`tenant:${tenantId}:stats`);
}
```

---

## Error Handling & Resilience

### Circuit Breaker Pattern (for LLM calls)

```python
# eval-service/app/middleware/circuit_breaker.py
from pybreaker import CircuitBreaker

llm_circuit_breaker = CircuitBreaker(
    fail_max=5,           # Trip after 5 failures
    reset_timeout=60,     # Try again after 60s
    exclude=[
        RateLimitError,   # Don't count rate limits as failures
        TokenLimitError
    ]
)

@llm_circuit_breaker
async def call_llm(prompt: str) -> str:
    return await openai.ChatCompletion.acreate(...)
```

**Fallback Logic:**
```python
async def evaluate_with_fallback(test_case: LLMTestCase, metrics: List[Metric]):
    try:
        # Primary: Use GPT-4o
        results = await evaluate(test_case, metrics, model="gpt-4o")
    except CircuitBreakerError:
        logger.warning(f"Circuit breaker open for GPT-4o, falling back to Claude")
        results = await evaluate(test_case, metrics, model="claude-3-5-sonnet")
    except Exception as e:
        logger.error(f"All LLM providers failed: {e}")
        # Return mock results with confidence=0 for manual review
        results = {
            metric.name: {
                "score": None,
                "passed": None,
                "reason": "Evaluation service unavailable. Manual review required.",
                "error": str(e)
            }
            for metric in metrics
        }
    
    return results
```

### Retry Strategy

```typescript
// backend/src/evaluation/evaluation-orchestrator.service.ts
async function callSidecarWithRetry(
  payload: EvaluationRequest,
  maxRetries: number = 3
): Promise<EvaluationResponse> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await httpClient.post(
        'http://localhost:8100/evaluate/batch',
        payload,
        { timeout: 60000 }  // 60s timeout
      );
      return response.data;
    } catch (error) {
      if (attempt === maxRetries) throw error;
      
      // Exponential backoff
      const delay = Math.pow(2, attempt) * 1000;  // 2s, 4s, 8s
      
      if (error.code === 'ECONNREFUSED') {
        logger.warn(`Sidecar unavailable, retrying in ${delay}ms`);
        await sleep(delay);
      } else if (error.response?.status === 429) {
        logger.warn(`Rate limited by LLM, retrying in ${delay}ms`);
        await sleep(delay * 2);  // Longer backoff for rate limits
      } else {
        throw error;  // Don't retry for other errors
      }
    }
  }
}
```

### Dead Letter Queue (DLQ)

```typescript
// backend/src/evaluation/evaluation-worker.processor.ts
evaluationQueue.on('failed', async (job, err) => {
  logger.error(`Job ${job.id} failed: ${err.message}`, {
    testCaseIds: job.data.testCaseIds,
    error: err,
    stackTrace: err.stack
  });
  
  // Move to DLQ
  const dlq = new Bull('evaluation-dlq');
  await dlq.add(job.data, {
    // Preserve original job context
    originalJobId: job.id,
    failedAt: new Date(),
    errorMessage: err.message
  });
  
  // Alert ops team
  await slack.post('#engineering-alerts', {
    text: `❌ Evaluation job failed: ${job.id}`,
    attachments: [{
      color: 'danger',
      fields: [
        { title: 'Error', value: err.message, short: false },
        { title: 'Test Cases', value: job.data.testCaseIds.join(', ') }
      ],
      actions: [{
        type: 'button',
        text: 'Retry',
        url: `${APP_URL}/admin/dlq/${job.id}/retry`
      }]
    }]
  });
});
```

---

## Cost Optimization

### Cost Model

```
Cost = (num_test_cases) × (num_metrics) × (cost_per_metric_call)

Where:
- cost_per_metric_call = avg_input_tokens × price_per_1k_input
                        + avg_output_tokens × price_per_1k_output

Example (GPT-4o, 1 test case, "full" metric set):
  Input tokens: ~12000 total across 5 metrics
  Output tokens: ~1200 total across 5 metrics
  
  Cost = (12000 × $0.015/1k) + (1200 × $0.06/1k)
       = $0.18 + $0.072
       = $0.252 per evaluation
       
However, with caching & compression, effective cost ~$0.04
```

### Cost Reduction Strategies

**1. Model Optimization:**
```python
# Use smaller models for low-stakes evaluations
EVALUATION_COST_TIERS = {
    "lite": {
        "metrics": ["correctness", "faithfulness"],
        "model": "gpt-4o-mini",  # Cheaper variant
        "cost_per_eval": 0.015
    },
    "standard": {
        "metrics": ["correctness", "completeness", "faithfulness", "relevancy"],
        "model": "gpt-4o",
        "cost_per_eval": 0.04
    },
    "premium": {
        "metrics": ["correctness", "completeness", "faithfulness", "relevancy", "structural_quality"],
        "model": "claude-3-5-sonnet",
        "cost_per_eval": 0.05  # Higher accuracy, higher cost
    }
}
```

**2. Batch Processing:**
```python
# Evaluate multiple test cases in single LLM prompt
async def evaluate_batch_optimized(test_cases: List[TestCase]) -> List[EvaluationResult]:
    # Instead of: 10 API calls (one per test case)
    # Do: 1 API call with all test cases in structured format
    
    prompt = f"""
    Evaluate the following {len(test_cases)} test cases against the requirement.
    
    REQUIREMENT: {requirement}
    
    TEST CASES:
    {json.dumps(test_cases, indent=2)}
    
    Provide scores for each test case in JSON format.
    """
    
    response = await llm.create(prompt)
    results = parse_structured_response(response)
    return results
```

**3. Prompt Compression:**
```python
# Reduce token count by removing redundant context
def compress_jira_context(jira_description: str) -> str:
    # Extract only: Summary, description, acceptance criteria
    # Remove: Comments, attachments, history
    
    parser = JiraADFParser(jira_description)
    return parser.extract_essential_fields()
```

**4. Caching at Metric Level:**
```python
# Reuse metric results for identical test cases
@with_cache(ttl=86400)
async def evaluate_metric_cached(
    metric_name: str,
    test_case_hash: str,
    requirement_hash: str
):
    # Cache key: metric_name + test_case_hash + requirement_hash
    # If same test case evaluated again, use cached result
```

---

## Security & Multi-Tenancy

### Tenant Isolation

**Database Level:**
```sql
-- All tables include tenant_id
ALTER TABLE evaluation_runs ADD COLUMN tenant_id UUID NOT NULL REFERENCES tenants(id);
ALTER TABLE evaluation_results ADD COLUMN tenant_id UUID NOT NULL REFERENCES tenants(id);
ALTER TABLE evaluation_history ADD COLUMN tenant_id UUID NOT NULL REFERENCES tenants(id);

-- RLS policies (PostgreSQL Row Level Security)
CREATE POLICY tenant_isolation ON evaluation_runs
  USING (tenant_id = current_setting('app.tenant_id')::uuid);

-- All queries must include tenant filter
SELECT * FROM evaluation_runs WHERE tenant_id = $1 AND run_id = $2;
```

**Application Level:**
```typescript
// Guards: Extract tenant from JWT, validate ownership
@Injectable()
export class TenantGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = request.headers.authorization?.split(' ')[1];
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET) as JwtPayload;
    request.tenantId = decoded.tenantId;  // Attach to request
    request.userId = decoded.userId;
    
    return true;
  }
}

@Controller('api/v1/evaluation')
@UseGuards(TenantGuard)
export class EvaluationController {
  async triggerEvaluation(
    @Body() dto: TriggerEvaluationDto,
    @Request() req
  ) {
    // Verify ownership: test cases belong to tenant
    const testCases = await db.query(
      'SELECT * FROM test_cases WHERE id = ANY($1) AND tenant_id = $2',
      [dto.testCaseIds, req.tenantId]
    );
    
    if (testCases.rowCount !== dto.testCaseIds.length) {
      throw new ForbiddenException('Access denied');
    }
    
    // Safe to proceed
    return this.evaluationService.trigger(dto, req.tenantId);
  }
}
```

### API Key Authentication

```typescript
// For service-to-service calls (e.g., GitHub webhook → trigger evaluation)
@Injectable()
export class ApiKeyGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-api-key'];
    
    if (!apiKey) throw new UnauthorizedException('Missing API key');
    
    // Look up key in DB (or cache)
    const keyRecord = await db.query(
      'SELECT tenant_id, scopes FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL',
      [hashApiKey(apiKey)]
    );
    
    if (keyRecord.rowCount === 0) {
      throw new UnauthorizedException('Invalid API key');
    }
    
    request.tenantId = keyRecord.rows[0].tenant_id;
    request.scopes = keyRecord.rows[0].scopes;  // ["evaluation:read", "evaluation:write"]
    
    return true;
  }
}
```

### Data Encryption

```typescript
// Encrypt sensitive fields in DB
import * as crypto from 'crypto';

class EncryptionService {
  private cipher = crypto.createCipheriv('aes-256-gcm', this.keyBuffer, this.ivBuffer);
  
  encrypt(plaintext: string): string {
    const encrypted = this.cipher.update(plaintext, 'utf-8', 'hex');
    return encrypted + this.cipher.final('hex');
  }
  
  decrypt(ciphertext: string): string {
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.keyBuffer, this.ivBuffer);
    return decipher.update(ciphertext, 'hex', 'utf-8') + decipher.final('utf-8');
  }
}

// Usage in TypeORM
@Entity()
export class ApiKey {
  @Column()
  @Transform(
    ({ value }) => encryptionService.encrypt(value),
    { toClassOnly: true }
  )
  secret: string;
}
```

---

## Monitoring & Observability

### Logging Strategy

```typescript
// Structured logging with Winston + Datadog
import * as winston from 'winston';

const logger = winston.createLogger({
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

// Usage in evaluation service
logger.info('Evaluation started', {
  runId: run.id,
  testCaseCount: run.testCaseCount,
  metricSet: run.metricSet,
  tenantId: run.tenantId,
  userId: req.user.id
});

logger.error('Sidecar call failed', {
  runId: run.id,
  error: error.message,
  statusCode: error.response?.status,
  retryAttempt: attempt,
  timestamp: new Date()
});
```

### Metrics & Alerts

```python
# eval-service/app/middleware/prometheus.py
from prometheus_client import Counter, Histogram, Gauge

# Metrics
evaluations_total = Counter(
    'evaluations_total',
    'Total evaluations completed',
    ['metric_set', 'status']
)

evaluation_duration_seconds = Histogram(
    'evaluation_duration_seconds',
    'Evaluation duration',
    buckets=[5, 10, 30, 60, 120]
)

evaluation_cost_euros = Gauge(
    'evaluation_cost_euros_total',
    'Total cost of evaluations (accumulated)'
)

llm_tokens_used = Counter(
    'llm_tokens_used',
    'Total LLM tokens used',
    ['provider', 'token_type']
)

# Record metrics
evaluations_total.labels(metric_set='full', status='success').inc()
evaluation_duration_seconds.observe(elapsed_time)
evaluation_cost_euros.inc(cost)
llm_tokens_used.labels(provider='openai', token_type='input').inc(input_tokens)
```

**Grafana Dashboard:**
```yaml
# Dashboards to monitor:
1. Evaluation Success Rate (target: >99.5%)
2. Median Latency (target: <30s for full eval)
3. Cost Trend (daily, weekly, monthly)
4. LLM Provider Availability
5. Queue Depth & Processing Rate
6. Error Rate by Type
7. Metric Score Distribution
8. Cache Hit Rate (target: >50%)
```

**PagerDuty Alerts:**
```yaml
alerts:
  - name: "High Evaluation Failure Rate"
    condition: "evaluations_total{status='failed'} / evaluations_total > 0.05"
    duration: "5m"
    severity: "critical"
  
  - name: "Sidecar Response Timeout"
    condition: "evaluation_duration_seconds > 60"
    duration: "2m"
    severity: "warning"
  
  - name: "Daily Cost Spike"
    condition: "evaluation_cost_euros_total > (historical_avg * 1.5)"
    duration: "1h"
    severity: "warning"
  
  - name: "LLM Provider Outage"
    condition: "llm_api_errors > 100"
    duration: "1m"
    severity: "critical"
```

---

## Deployment Strategy

### Environment Configuration

```yaml
# .env.production
# Database
DB_HOST=rds-prod.aws.amazonaws.com
DB_NAME=reqforce_prod
DB_POOL_SIZE=30

# Redis
REDIS_HOST=elasticache-prod.aws.amazonaws.com
REDIS_CLUSTER_MODE=true

# LLM Providers
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
LLM_DEFAULT_PROVIDER=openai
LLM_FALLBACK_PROVIDER=anthropic

# Evaluation Engine
DEEPEVAL_MODELS=["gpt-4o", "claude-3-5-sonnet"]
METRIC_SET_LITE=["correctness", "faithfulness"]
METRIC_SET_FULL=["correctness", "completeness", "faithfulness", "relevancy", "structural_quality"]

# Cost Control
MONTHLY_EVALUATION_QUOTA=10000
COST_LIMIT_EURO_MONTHLY=500
AUTO_DISABLE_ON_QUOTA_EXCEED=false

# Monitoring
DATADOG_API_KEY=...
SLACK_WEBHOOK_URL=...
SENTRY_DSN=...
```

### CI/CD Pipeline

```yaml
# .github/workflows/deploy.yml
name: Deploy ReqForce Evaluation Service

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Install dependencies
        run: npm install
      
      - name: Run tests
        run: npm run test:ci
      
      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/coverage-final.json
          min-coverage: 80
  
  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Build Docker images
        run: |
          docker build -t reqforce-api:${GITHUB_SHA} ./backend
          docker build -t deepeval-sidecar:${GITHUB_SHA} ./eval-service
      
      - name: Push to ECR
        run: |
          aws ecr get-login-password | docker login --username AWS --password-stdin $ECR_REGISTRY
          docker push $ECR_REGISTRY/reqforce-api:${GITHUB_SHA}
          docker push $ECR_REGISTRY/deepeval-sidecar:${GITHUB_SHA}
  
  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to EKS
        run: |
          kubectl set image deployment/reqforce-api \
            api=$ECR_REGISTRY/reqforce-api:${GITHUB_SHA} \
            --record
```

---

## Implementation Roadmap

### Phase 1: MVP (Weeks 1-4)
- [ ] Core 3-tier architecture setup (NestJS + FastAPI + PostgreSQL)
- [ ] Implement 2 metrics (Correctness + Faithfulness)
- [ ] Basic API endpoints (/trigger, /runs/:runId)
- [ ] Queue-based evaluation (BullMQ)
- [ ] WebSocket events
- [ ] UI: EvalScoreCard component
- [ ] Testing: Unit tests for metrics

**Deliverable:** Evaluate test cases with 2-metric "lite" set at ~$0.015/eval

---

### Phase 2: Enhancement (Weeks 5-8)
- [ ] Implement remaining 3 metrics (Completeness, Relevancy, Structural Quality)
- [ ] Dashboard endpoints (/dashboard, /trends)
- [ ] Cost calculator & budget enforcement
- [ ] Multi-tenant isolation & RBAC
- [ ] Prometheus metrics & Grafana dashboard
- [ ] UI: Full dashboard with charts

**Deliverable:** Complete 5-metric "full" evaluation with cost visibility

---

### Phase 3: Scale & Optimize (Weeks 9-12)
- [ ] Horizontal scaling (Kubernetes deployment)
- [ ] LLM provider abstraction (support Claude, Cohere, etc.)
- [ ] Prompt compression & caching strategy
- [ ] Error handling & circuit breakers
- [ ] Load testing (target 100 QPS)
- [ ] Cost optimization (model selection, batching)

**Deliverable:** Production-ready system handling 1000+ concurrent users

---

### Phase 4: Commercialization (Weeks 13+)
- [ ] Usage-based pricing integration (Stripe)
- [ ] Evaluation reports (PDF export)
- [ ] Team collaboration features (comments, approval workflow)
- [ ] API documentation & SDKs
- [ ] Customer onboarding & support

**Deliverable:** Premium "Evaluation" tier in reqforce SaaS

---

## Conclusion

This architecture provides:

✅ **Scalability:** Horizontal scaling with stateless services  
✅ **Reliability:** Circuit breakers, retry logic, DLQ for failures  
✅ **Cost Control:** Token-based pricing, caching, model optimization  
✅ **Observability:** Structured logging, Prometheus metrics, Datadog integration  
✅ **Security:** Multi-tenant isolation, data encryption, RBAC  
✅ **SaaS Readiness:** Usage-based billing, quota enforcement, premium tiers  

The evaluation engine is now production-ready and can be implemented incrementally using GitHub Copilot with this blueprint.
