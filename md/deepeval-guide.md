# DeepEval — A Complete Guide for Junior Developers & Testers

## Part 1: What is DeepEval? (The Problem It Solves)

### The Core Problem
When you generate test cases using AI (like GPT-4o), how do you know if they're any good?

A human reviewer could read each test case and judge:
- "Does this actually test the requirement?"
- "Are the steps clear?"
- "Did we miss any acceptance criteria?"

But if you generate **1,000 test cases**, manual review is impossible. You need an automated judge.

### The Solution
**DeepEval is an open-source Python framework that uses LLMs (like GPT-4o) to judge the quality of AI-generated outputs.**

Think of it as **"AI judging AI"**. Instead of a human reading each test case, another AI reads it and scores it from 0.0 to 1.0 against specific criteria.

### Why Use an LLM as a Judge?
- Humans are subjective, slow, and inconsistent
- Rule-based validators (regex, grammar checks) can't understand *meaning*
- An LLM can read a requirement AND a test case, and reason: "Yes, this test case correctly validates the login flow described in the ticket"

---

## Part 2: The 5 Evaluation Metrics — Detailed Explanation

Our project uses **5 metrics** to score every test case. Each one answers a different question.

### Metric 1: Correctness (`correctness`)
**File:** `eval-service/app/metrics/correctness.py`
**Question it answers:** *Does this test case correctly validate the requirement?*
**Threshold:** 0.60 (60%)
**Technology:** G-Eval (custom LLM-judged metric)

**What the judge LLM is told:**
> "Evaluate whether the generated test case correctly validates the software requirement. Score highly if it:
> 1. Addresses the core functionality in the requirement
> 2. Has test steps that logically verify the acceptance criteria
> 3. Includes realistic input data
> 4. Has expected results that would genuinely confirm correct behavior
> 5. Covers the stated scenario without unrelated checks"

**Example:**
- Requirement: *"User should be able to log in with email and password"*
- Good test case (score ~0.9): Steps to enter email, enter password, click login, verify redirect to dashboard
- Bad test case (score ~0.3): Steps to test the signup form instead

---

### Metric 2: Completeness (`completeness`)
**File:** `eval-service/app/metrics/completeness.py`
**Question it answers:** *Are all acceptance criteria covered by test steps?*
**Threshold:** 0.50 (50%)
**Technology:** G-Eval

**Why it's different from Correctness:**
- **Correctness** = "Is the test valid?"
- **Completeness** = "Does the test cover everything?"

**Example:**
- Ticket has 3 acceptance criteria: (1) valid login, (2) invalid password shows error, (3) account lockout after 5 attempts
- A test case covering only criteria (1) → Completeness ~0.33
- A test case covering all three → Completeness ~0.95

---

### Metric 3: Faithfulness (`faithfulness`)
**File:** `eval-service/app/metrics/faithfulness.py`
**Question it answers:** *Does the test case make claims NOT supported by the source requirement?*
**Threshold:** 0.70 (70%)
**Technology:** DeepEval's built-in `FaithfulnessMetric` (hallucination detector)

**How it works under the hood:**
1. Extract every factual claim from the test case (e.g. "System times out after 30 seconds")
2. Check each claim against the source Jira ticket
3. Score = (supported claims) / (total claims)

**Why this matters:**
LLMs hallucinate. They make up details. If the ticket says nothing about a 30-second timeout but the test case asserts one, that's a hallucination — the test will fail in production because the real system behaves differently.

---

### Metric 4: Relevancy (`relevancy`)
**File:** `eval-service/app/metrics/relevancy.py`
**Question it answers:** *Does the test case address what was asked?*
**Threshold:** 0.60 (60%)
**Technology:** DeepEval's built-in `AnswerRelevancyMetric`

**How it works:**
The judge LLM decomposes the test case into statements and checks what fraction of them are relevant to the input requirement.

**Example of low relevancy:**
- Requirement: *"Validate credit card payment flow"*
- Test case includes steps for: card validation (relevant), checking the homepage footer links (irrelevant), verifying the logout button (irrelevant)
- → Relevancy ~0.33

---

### Metric 5: Structural Quality (`structural_quality`)
**File:** `eval-service/app/metrics/structural_quality.py`
**Question it answers:** *Are the test steps clear, specific, and well-ordered?*
**Threshold:** 0.50 (50%)
**Technology:** G-Eval

**What it looks for:**
- Clear action verbs ("Click the Login button" vs. vague "do the login")
- Specific input data ("enter 'user@test.com'" vs. "enter email")
- Measurable expected results
- Logical ordering (Step 1 → Step 2 → Step 3)
- Proper preconditions

---

## Part 3: G-Eval vs Built-in Metrics (A Key Concept)

DeepEval offers two kinds of metrics:

### Built-in Metrics (Faithfulness, Relevancy)
- Pre-written by DeepEval's authors
- You just specify a threshold
- Have their own sophisticated LLM prompts internally

### G-Eval (Correctness, Completeness, Structural Quality)
- **Custom metric** — YOU write the criteria
- DeepEval converts your criteria into a "chain-of-thought" prompt
- The LLM reasons through your criteria step-by-step and outputs a score
- Gives you full control over what's being measured

Here's an actual G-Eval definition from our code (`eval-service/app/metrics/correctness.py`):

```python
GEval(
    name="Test Case Correctness",
    model="gpt-4o",
    criteria="Evaluate whether the generated test case correctly validates...",
    evaluation_params=[
        LLMTestCaseParams.INPUT,           # The requirement
        LLMTestCaseParams.ACTUAL_OUTPUT,   # The test case
        LLMTestCaseParams.EXPECTED_OUTPUT, # The acceptance criteria
    ],
    threshold=0.6,
)
```

---

## Part 4: Project Architecture — How It's All Wired Up

Our project uses a **3-tier architecture** for evaluation:

```
┌─────────────┐      ┌──────────────┐      ┌──────────────────┐
│  React UI   │─────▶│  NestJS API  │─────▶│  Python Sidecar  │
│  (Frontend) │◀─────│  (Backend)   │◀─────│  (DeepEval)      │
└─────────────┘      └──────────────┘      └──────────────────┘
                            │
                            ▼
                      ┌──────────────┐
                      │  PostgreSQL  │
                      │  + Redis     │
                      └──────────────┘
```

### Why 3 Tiers?
- **DeepEval is Python-only** — can't run directly from Node.js
- So we built a **FastAPI sidecar service** (port 8100) that wraps DeepEval
- NestJS talks to it over HTTP

---

## Part 5: The REST API Endpoints

### Backend Endpoints (NestJS — port 3000)
All under `/api/v1/evaluation/`:

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `POST` | `/trigger` | Queue evaluation for specific test case IDs |
| `POST` | `/trigger-project` | Evaluate all test cases in a Jira project |
| `GET` | `/runs?page=1&pageSize=20` | List evaluation runs (paginated) |
| `GET` | `/runs/:runId` | Get full details of one run (with per-test-case results) |
| `GET` | `/results/:testCaseId` | All historical results for a test case |
| `GET` | `/results/:testCaseId/latest` | Most recent score (used for badge display) |
| `GET` | `/dashboard` | Aggregate stats (avg score, pass rate, distribution) |
| `GET` | `/dashboard/trends?days=30` | Time-series data for trend charts |
| `GET` | `/dashboard/distribution` | Score histogram buckets |

### Python Sidecar Endpoints (FastAPI — port 8100)
Internal-only, called by NestJS:

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/health` | Service liveness check |
| `GET` | `/metrics` | List available metric names |
| `POST` | `/evaluate/` | Evaluate a single test case |
| `POST` | `/evaluate/batch` | Evaluate multiple test cases |

---

## Part 6: End-to-End Flow — Evaluating One Test Case

Let's trace what happens when a tester clicks **"Evaluate Now"** on a test case:

### Step 1: UI → Backend (HTTP POST)
User clicks "Evaluate Now" in `frontend/src/components/shared/EvalScoreCard.tsx`.
Frontend calls:
```
POST /api/v1/evaluation/trigger
Body: { testCaseIds: ["abc-123"], metricSet: "full" }
```

### Step 2: Backend Queues a Job
`backend/src/evaluation/evaluation.service.ts`:
1. Creates an `EvaluationRun` DB row with `status: 'queued'`
2. Pushes a job to the BullMQ `evaluation` queue (Redis-backed)
3. Returns `{ runId, estimatedCostEuro, estimatedDurationSeconds }`

**Why a queue?** Evaluation takes 10–30 seconds (multiple LLM calls). A synchronous HTTP request would time out.

### Step 3: Worker Picks Up the Job
`backend/src/evaluation/evaluation-worker.processor.ts` processes the job:
1. Updates `run.status = 'processing'`
2. Emits WebSocket event: `evaluation:queued` → UI shows spinner
3. Loops through test case IDs:
   - Fetches the test case + its Jira ticket from Postgres
   - Extracts plain text from Jira's ADF (rich-text) format
   - Builds a request to the Python sidecar

### Step 4: Backend → Python Sidecar (HTTP)
The worker calls:
```
POST http://localhost:8100/evaluate/
Body: {
  test_case: { test_case_id, title, steps, ... },
  requirement_text: "User story summary + description",
  acceptance_criteria: ["AC1", "AC2", ...],
  jira_description: "Full Jira text",
  metric_names: ["correctness", "completeness", "faithfulness", "relevancy", "structural_quality"]
}
```

### Step 5: Python Sidecar Runs DeepEval
`eval-service/app/services/evaluator.py`:

1. **Build the DeepEval test case object:**
```python
test_case = LLMTestCase(
    input=request.requirement_text,              # What we asked for
    actual_output=json.dumps(test_case),         # What the AI produced
    expected_output=json.dumps(acceptance_criteria), # The ground truth
    retrieval_context=[jira_description],        # Source material
)
```

2. **Run each metric in a thread pool** (to avoid blocking FastAPI's event loop):
```python
for key, metric in keyed_metrics:
    await loop.run_in_executor(None, metric.measure, test_case)
```

   Under the hood, each `metric.measure()` call:
   - Sends a prompt to GPT-4o
   - Parses the LLM's JSON response
   - Populates `metric.score` (0.0–1.0) and `metric.reason` (explanation text)

3. **Collect results** keyed by registry name (`"correctness"`, `"faithfulness"`, etc.)

4. **Compute overall score** = mean of all metric scores

5. **Estimate cost** based on the model's per-token pricing (~€0.04 per full eval with GPT-4o)

6. **Return the response:**
```json
{
  "metrics": {
    "correctness":   { "score": 0.85, "passed": true,  "reason": "The test correctly validates..." },
    "completeness":  { "score": 0.60, "passed": true,  "reason": "Covers 3 of 5 ACs..." },
    "faithfulness":  { "score": 1.00, "passed": true,  "reason": "All claims supported" },
    "relevancy":     { "score": 0.75, "passed": true,  "reason": "Mostly relevant, one irrelevant step" },
    "structural_quality": { "score": 0.80, "passed": true, "reason": "Steps are clear and specific" }
  },
  "overall_score": 0.80,
  "passed": true,
  "cost_euro": 0.0384,
  "eval_duration_ms": 14250,
  "model_used": "gpt-4o"
}
```

### Step 6: Backend Stores Results
The worker:
1. Creates an `EvaluationResult` row in Postgres with each metric score
2. Updates the test case's denormalized `qualityScore`, `lastEvaluatedAt`, `evalPass`
3. Invalidates Redis cache for this test case
4. Tracks token usage for budget enforcement
5. Emits WebSocket event: `evaluation:completed`
6. Creates a notification

### Step 7: UI Updates in Real-Time
The `frontend/src/providers/SocketProvider.tsx` listens for `evaluation:completed`:
1. Force-refetches all evaluation queries
2. Shows a toast: *"Evaluation complete — avg score: 0.80, pass rate: 100%"*
3. The `EvalScoreCard` component auto-refreshes and shows:
   - Circular score ring (80%)
   - Radar chart across 5 metrics
   - Per-metric progress bars
   - Expandable "AI Assessment" reasons

---

## Part 7: Metric Sets — Full vs Lite

The project supports two evaluation "sets":

### `full` (all 5 metrics)
- Used when users click "Evaluate Now" manually
- ~€0.04 per test case
- ~30 seconds per test case
- Most thorough

### `lite` (only `correctness` + `faithfulness`)
- Used **automatically** after generation
- ~€0.015 per test case
- ~10 seconds per test case
- Fast sanity-check

This lets the system auto-evaluate every generated test case cheaply, with full evaluation on-demand.

---

## Part 8: Key Takeaways for Testers

1. **Scores are probabilistic, not absolute.** A test case with score 0.7 isn't "70% correct" — it's "the judge LLM is fairly confident this meets the criteria."

2. **Read the `reason` field.** Every metric explains *why* it scored what it did. That's gold for debugging AI-generated test cases.

3. **Thresholds define "passing":** A metric score of 0.65 passes for Correctness (threshold 0.6) but fails for Faithfulness (threshold 0.7). This is intentional — we're stricter about hallucinations than completeness.

4. **The judge can be wrong.** Always spot-check. If you disagree with the score, regenerate the test case or edit it manually.

5. **Cost matters.** Each full evaluation costs about €0.04. The `Total Cost` and per-test-case cost are displayed in the UI — watch the budget.

---

## Further Reading

- **DeepEval docs:** https://www.deepeval.com
- **G-Eval paper:** Liu et al., 2023 — *G-Eval: NLG Evaluation using GPT-4 with Better Human Alignment*
- **Our metric definitions:** `eval-service/app/metrics/`
