# Jira Ticket Lifecycle Workflow — Implementation Architecture

**Version:** 1.0.0
**Owner:** ReqForce Engineering
**Scope:** Full backend + frontend implementation plan for the JIRA ticket import/update workflow

---

## 1. ICEOP Prompt

> **Persona:** You are a Senior Full-Stack Engineer with deep expertise in NestJS, BullMQ, TypeORM, and React. You follow clean architecture principles and build production-grade, observable systems.
>
> **Instruction:** Implement the complete Jira ticket lifecycle workflow as defined in this document. Every state transition must be explicit, every failure path must be handled, and every threshold must match the specification exactly. Do not invent new states or skip states.
>
> **Context:** The existing codebase has a partial implementation. The `JiraTicketStatus` enum is missing 8 statuses. The dedup service sets tickets to `NEW`/`UPDATED` instead of `READY_FOR_PARSING`. The parser has no retry logic and does not set `PARSING` status before calling the LLM. The scoring service uses a threshold of `score >= 8/9` (~89%) instead of `pct >= 80%`, and has no routing for the 60–79% review path or the <60% rejection path. The generation worker reverts failed tickets to `READY_FOR_GENERATION` instead of `NEEDS_FIX` when retries are exhausted. There is no human review endpoint, no cancellation at the ticket level, and no reprocessing trigger. The `hasContentChanged()` function in the dedup service does not check acceptance criteria changes. All of these gaps must be closed.
>
> **Example:** When a new ticket is imported, the expected status progression is: `READY_FOR_PARSING` → `PARSING` → `SCORING` → `GENERATION_QUEUED` → `GENERATING` → `GENERATED`. Any deviation from this chain is a bug.
>
> **Tone:** Precise and technical. Use exact enum values, exact file paths, and exact method names. No ambiguity.
>
> **Output:** Implement the changes described in Section 4 (Backend) and Section 5 (Frontend) of this document. Every file change is listed with what must change and why.

---

## 2. State Machine Reference

| Status | Description |
|---|---|
| `READY_FOR_PARSING` | Entry state. Ticket received from Jira (new or content-changed update). |
| `PARSING` | LLM extracting structured fields from raw summary/description/AC. |
| `SCORING` | LLM evaluating requirement quality. Score 0–9 raw / 0–100%. |
| `REVIEW_REQUIRED` | Score 60–79%. Awaiting human approval before generation. |
| `GENERATION_QUEUED` | Score >= 80% (auto) or human-approved. Job in BullMQ queue. |
| `GENERATING` | BullMQ worker actively generating test cases. |
| `GENERATED` | Test cases successfully created. Event emitted. |
| `REJECTED` | Score < 60% (auto) or human-rejected. Terminal. |
| `NEEDS_FIX` | Retries exhausted at any stage. Terminal (manual intervention). |
| `CANCELLED` | Explicitly cancelled from any active state. Terminal. |
| `REPROCESSING_REQUIRED` | Exception path: resets from GENERATED back to READY_FOR_PARSING. |
| `NEW` *(legacy)* | Replaced by READY_FOR_PARSING. Kept for DB migration only. |
| `UPDATED` *(legacy)* | Replaced by READY_FOR_PARSING. Kept for DB migration only. |
| `COMPLETED` *(legacy)* | Replaced by GENERATED. Kept for DB migration only. |

---

## 3. Full Workflow

### Scenario A: New Ticket Imported

**Trigger:** Jira sync or webhook fires. `jira-dedup.service.ts` finds no matching `jiraKey` in DB.

---

#### Happy Path

| Step | Action | Resulting Status |
|---|---|---|
| 1 | Ticket inserted into DB | `READY_FOR_PARSING` |
| 2 | `parseTicket()` called, LLM extracts fields | `PARSING` |
| 3 | Parsing succeeds — `parsedFields`, `parsedAt` set | (in-flight → scoring) |
| 4 | `scoreTicket()` called, LLM evaluates quality | `SCORING` |
| 5 | Score >= 80% — auto-queue triggered | `GENERATION_QUEUED` |
| 6 | BullMQ worker picks up job | `GENERATING` |
| 7 | Test cases + steps saved to DB | `GENERATED` |
| 8 | Event emitted: `ticket.status.generated` | — |
| 9 | Notifications sent: `GENERATION_COMPLETE`, `APPROVAL_NEEDED` | **End** |

---

#### Sad Path 1 — Parsing Failure

| Step | Action | Status |
|---|---|---|
| 1 | `parseTicket()` called | `PARSING` |
| 2 | LLM call fails | retry (attempt <= N, default N=3) |
| 3 | Retry with exponential backoff | `PARSING` |
| 4 | All retries exhausted | `NEEDS_FIX` |
| 5 | Notification: `PARSING_FAILED` | **End** |

Manual recovery: `POST /tickets/:id/reprocess` resets to `READY_FOR_PARSING`.

---

#### Sad Path 2 — Scoring Failure

| Step | Action | Status |
|---|---|---|
| 1 | Parsing succeeds → scoring begins | `SCORING` |
| 2 | LLM call fails | retry (attempt <= N) |
| 3 | All retries exhausted | `NEEDS_FIX` |
| 4 | Notification: `SCORING_FAILED` | **End** |

---

#### Sad Path 3 — Score 60–79% (Human Review)

| Step | Action | Status |
|---|---|---|
| 1 | Scoring completes, score 60–79% | `REVIEW_REQUIRED` |
| 2 | Notification: `REVIEW_REQUIRED` sent | — |
| 3a | Human **approves** via `POST /tickets/:id/review` | `GENERATION_QUEUED` → continue happy path step 6 |
| 3b | Human **rejects** via `POST /tickets/:id/review` | `REJECTED` → **End** |

---

#### Sad Path 4 — Score < 60% (Auto-Reject)

| Step | Action | Status |
|---|---|---|
| 1 | Scoring completes, score < 60% | `REJECTED` |
| 2 | Notification: `TICKET_REJECTED` | **End** |

---

#### Sad Path 5 — Generation Failure

| Step | Action | Status |
|---|---|---|
| 1 | Worker picks up job | `GENERATING` |
| 2 | LLM call fails | BullMQ retries (attempts: 3, backoff 1s/3s/9s) |
| 3 | Status stays `GENERATING` on each retry | — |
| 4 | BullMQ `onFailed` fires after all retries | `NEEDS_FIX` |
| 5 | Notification: `GENERATION_FAILED` | **End** |

Manual recovery: `POST /tickets/:id/requeue` (if `parsedFields` intact) re-queues to `GENERATION_QUEUED`.

---

#### Sad Path 6 — Cancellation

| Step | Action | Status |
|---|---|---|
| 1 | Any active state (see guard table in Section 6) | — |
| 2 | `POST /tickets/:id/cancel` called | `CANCELLED` |
| 3 | BullMQ job removed if in queue | **End** |

---

#### Exception Path — Reprocessing

| Step | Action | Status |
|---|---|---|
| 1 | Ticket is `GENERATED` | — |
| 2 | `POST /tickets/:id/reprocess` called | `REPROCESSING_REQUIRED` |
| 3 | `parsedFields`, scores, evaluations cleared | — |
| 4 | Auto-reset | `READY_FOR_PARSING` |
| 5 | `parseTicket()` triggered | → re-enter happy path step 2 |

---

### Scenario B: Existing Ticket Updated

#### B1 — Title, Description, or Acceptance Criteria Changed

**Trigger:** Jira sync or webhook fires. `hasContentFieldChanged()` returns `true`.

| Step | Action | Status |
|---|---|---|
| 1 | Content diff detected (summary OR description OR AC) | — |
| 2 | `parsedFields`, `requirementScore`, `requirementScorePct`, `requirementEvaluation` cleared | — |
| 3 | `parseRetryCount`, `scoreRetryCount` reset to 0 | — |
| 4 | `contentChangedAt` set to now | — |
| 5 | Status reset to `READY_FOR_PARSING` | `READY_FOR_PARSING` |
| 6 | `parseTicket()` triggered | → full happy/sad path from step 2 |

**Guard:** If current status is `GENERATING`, fields are updated but status is **not** reset. After generation completes, the `ticket.status.generated` event triggers a reprocess check.

---

#### B2 — Metadata Only Changed

**Trigger:** `hasContentFieldChanged()` = false, `hasMetadataChanged()` = true (priority, assignee, labels, jiraStatus).

| Step | Action | Status |
|---|---|---|
| 1 | Metadata fields updated in DB | Unchanged |
| 2 | No parse, score, or generation triggered | **End** |

---

#### B3 — No Change Detected

| Step | Action |
|---|---|
| 1 | Both `hasContentFieldChanged()` and `hasMetadataChanged()` return false |
| 2 | Ticket skipped — no DB write |

---

## 4. Backend Implementation

### 4.1 Entity Changes

**File:** `backend/src/jira/entities/jira-ticket.entity.ts`

**Add to `JiraTicketStatus` enum:**
```typescript
READY_FOR_PARSING = 'ready_for_parsing',
PARSING = 'parsing',
SCORING = 'scoring',
REVIEW_REQUIRED = 'review_required',
GENERATION_QUEUED = 'generation_queued',
GENERATING = 'generating',
GENERATED = 'generated',
REJECTED = 'rejected',
NEEDS_FIX = 'needs_fix',
CANCELLED = 'cancelled',
REPROCESSING_REQUIRED = 'reprocessing_required',
// Legacy - retain for migration compatibility
NEW = 'new',
UPDATED = 'updated',
COMPLETED = 'completed',
SKIPPED = 'skipped',
```

**Fix `getRequirementScoreLabel()` threshold:**
```typescript
// Before: pct >= 89
// After:  pct >= 80
if (p >= 80) return 'Auto-Generate Ready';
if (p >= 60) return 'Needs Improvement';
return 'Poor';
```

**Add columns to `JiraTicket` entity:**
```typescript
@Column({ type: 'int', default: 0, name: 'parse_retry_count' })
parseRetryCount!: number;

@Column({ type: 'int', default: 0, name: 'score_retry_count' })
scoreRetryCount!: number;

@Column({ type: 'text', nullable: true, name: 'last_error' })
lastError!: string | null;

@Column({ type: 'timestamptz', nullable: true, name: 'content_changed_at' })
contentChangedAt!: Date | null;
```

---

### 4.2 Dedup Service Changes

**File:** `backend/src/jira/jira-dedup.service.ts`

**Change 1 — New ticket initial status:**
```typescript
// Before: status: JiraTicketStatus.NEW
status: JiraTicketStatus.READY_FOR_PARSING,
```

**Change 2 — Updated ticket logic:**
```typescript
const isContentChange = this.hasContentFieldChanged(existing, issue);
const isMetadataChange = this.hasMetadataChanged(existing, issue);

if (isContentChange) {
  // Update all fields
  // ...existing field assignments...
  if (existing.status !== JiraTicketStatus.GENERATING) {
    existing.parsedFields = null;
    existing.requirementScore = null;
    existing.requirementScorePct = null;
    existing.requirementEvaluation = null;
    existing.parseRetryCount = 0;
    existing.scoreRetryCount = 0;
    existing.contentChangedAt = new Date();
    existing.status = JiraTicketStatus.READY_FOR_PARSING;
  }
  // If GENERATING: update fields silently, do not reset status
} else if (isMetadataChange) {
  // Update metadata fields only, do not change status
  existing.jiraStatus = issue.fields?.status?.name || existing.jiraStatus;
  existing.priority = issue.fields?.priority?.name || existing.priority;
  existing.assignee = extractedFields.assignee ?? existing.assignee;
  existing.labels = extractedFields.labels ?? existing.labels;
  // Do NOT touch: status, parsedFields, requirementScore
}
// If neither changed: skip entirely
```

**Change 3 — Split `hasContentChanged()` into two methods:**
```typescript
// Triggers full re-process (Title, Description, Acceptance Criteria)
private hasContentFieldChanged(existing: JiraTicket, rawIssue: any): boolean {
  const newSummary = rawIssue.fields?.summary || '';
  const newDescription = rawIssue.fields?.description || '';
  const acRaw = rawIssue.fields?.customfield_10074 || rawIssue.fields?.customfield_10109;
  const newAC = JSON.stringify(
    Array.isArray(acRaw) ? acRaw : acRaw ? [acRaw] : []
  );
  const existingAC = JSON.stringify(existing.acceptanceCriteria || []);
  return (
    existing.summary !== newSummary ||
    existing.description !== newDescription ||
    existingAC !== newAC
  );
}

// Metadata only — no re-process triggered
private hasMetadataChanged(existing: JiraTicket, rawIssue: any): boolean {
  const newStatus = rawIssue.fields?.status?.name || '';
  const newPriority = rawIssue.fields?.priority?.name || '';
  const newAssignee =
    rawIssue.fields?.assignee?.displayName ||
    rawIssue.fields?.assignee?.emailAddress || '';
  const newLabels = JSON.stringify(rawIssue.fields?.labels || []);
  return (
    existing.jiraStatus !== newStatus ||
    (existing.priority || '') !== newPriority ||
    (existing.assignee || '') !== newAssignee ||
    JSON.stringify(existing.labels || []) !== newLabels
  );
}
```

**Change 4 — Auto-trigger parsing after dedup:**

After collecting new/content-updated tickets, call:
```typescript
const toParseIds = [
  ...newTickets.map(t => t.id),
  ...updatedTickets
    .filter(t => t.status === JiraTicketStatus.READY_FOR_PARSING)
    .map(t => t.id),
];
if (toParseIds.length > 0) {
  await this.parserService.enqueueParseForTickets(toParseIds, fetchedBy, 'system');
}
```

---

### 4.3 Parser Service Changes

**File:** `backend/src/parser/parser.service.ts`

**Change 1 — Set `PARSING` status before LLM call:**
```typescript
await this.ticketRepository.update(ticket.id, {
  status: JiraTicketStatus.PARSING,
});
```

**Change 2 — Retry loop with exponential backoff:**
```typescript
const MAX_RETRIES = this.configService.get<number>('parser.maxRetries', 3);
const RETRY_DELAY_MS = this.configService.get<number>('parser.retryDelayMs', 2000);

for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
  try {
    const result = await this.llmService.generateStructured(/* ... */);
    await this.jiraService.updateParsedFields(ticket.id, result.data);
    return result.data;
  } catch (error: any) {
    if (attempt === MAX_RETRIES) {
      await this.ticketRepository.update(ticket.id, {
        status: JiraTicketStatus.NEEDS_FIX,
        lastError: error.message,
        parseRetryCount: attempt,
      });
      throw error;
    }
    await this.ticketRepository.update(ticket.id, { parseRetryCount: attempt });
    await new Promise(r => setTimeout(r, RETRY_DELAY_MS * attempt));
  }
}
```

**Change 3 — Trigger scoring on parse success:**

`updateParsedFields()` in `JiraService` currently sets status to `READY_FOR_GENERATION`. Change it to set `SCORING`, then immediately call:
```typescript
await this.requirementScoringService.scoreTicket(ticket.id, userId, userRole);
```

**Change 4 — New `enqueueParseForTickets()` method:**
```typescript
async enqueueParseForTickets(
  ticketIds: string[],
  userId: string,
  userRole: string,
): Promise<void> {
  for (const ticketId of ticketIds) {
    setImmediate(async () => {
      try {
        const ticket = await this.jiraService.getTicketById(ticketId);
        await this.parseTicket(ticket, userId, userRole);
      } catch (err: any) {
        this.logger.warn(`Background parse failed for ${ticketId}: ${err.message}`);
      }
    });
  }
}
```

---

### 4.4 Requirement Scoring Service Changes

**File:** `backend/src/requirement-scoring/requirement-scoring.service.ts`

**Change 1 — Set `SCORING` status at start of scoring:**
```typescript
await this.ticketRepository.update(ticketId, {
  status: JiraTicketStatus.SCORING,
});
```

**Change 2 — Fix auto-generate threshold (89% → 80%):**
```typescript
// Before: const autoGenerateTriggered = evaluation.totalScore >= 8;
const autoGenerateTriggered = evaluation.totalPct >= 80;
```

**Change 3 — Score band routing:**
```typescript
if (evaluation.totalPct >= 80) {
  ticket.status = JiraTicketStatus.GENERATION_QUEUED;
  await this.generatorService.queueGeneration(
    {
      ticketIds: [ticketId],
      options: {
        testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'],
        priority: 'normal',
      },
    },
    requestingUserId,
    requestingUserRole,
  );
} else if (evaluation.totalPct >= 60) {
  ticket.status = JiraTicketStatus.REVIEW_REQUIRED;
  await this.notificationsService.send(
    requestingUserId,
    NotificationType.REVIEW_REQUIRED,
    `[${ticket.jiraKey}] Review Required`,
    `Requirement score ${evaluation.totalPct}% — human review needed before generation.`,
    { ticketId, requirementScorePct: evaluation.totalPct },
  );
} else {
  ticket.status = JiraTicketStatus.REJECTED;
  await this.notificationsService.send(
    requestingUserId,
    NotificationType.TICKET_REJECTED,
    `[${ticket.jiraKey}] Ticket Rejected`,
    `Requirement score ${evaluation.totalPct}% is below the 60% threshold.`,
    { ticketId, requirementScorePct: evaluation.totalPct },
  );
}
```

**Change 4 — Add retry logic for LLM scoring failures:**
```typescript
const MAX_RETRIES = this.configService.get<number>('scoring.maxRetries', 3);
const RETRY_DELAY_MS = this.configService.get<number>('scoring.retryDelayMs', 2000);

for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
  try {
    const response = await this.llmService.generate(/* ... */);
    rawResponse = response.content;
    break;
  } catch (err: any) {
    if (attempt === MAX_RETRIES) {
      await this.ticketRepository.update(ticketId, {
        status: JiraTicketStatus.NEEDS_FIX,
        lastError: err.message,
        scoreRetryCount: attempt,
      });
      throw err;
    }
    await this.ticketRepository.update(ticketId, { scoreRetryCount: attempt });
    await new Promise(r => setTimeout(r, RETRY_DELAY_MS * attempt));
  }
}
```

---

### 4.5 Generator Worker Changes

**File:** `backend/src/generator/generator-worker.processor.ts`

**Change 1 — Use `GENERATED` instead of `COMPLETED`:**
```typescript
// Before: status: JiraTicketStatus.COMPLETED
await this.ticketRepository.update(ticketId, {
  status: JiraTicketStatus.GENERATED,
});
```

**Change 2 — Emit event on generation success:**
```typescript
// Inject EventEmitter2 in constructor
this.eventEmitter.emit('ticket.status.generated', {
  ticketId,
  ticketKey,
  testCaseCount: savedTestCases.length,
  userId,
});
```

**Change 3 — Add `onFailed` hook for retry exhaustion:**
```typescript
@OnWorkerEvent('failed')
async onFailed(job: Job<GenerationJobData>, error: Error): Promise<void> {
  const isExhausted = job.attemptsMade >= (job.opts.attempts ?? 3);
  if (isExhausted) {
    await this.ticketRepository.update(job.data.ticketId, {
      status: JiraTicketStatus.NEEDS_FIX,
      lastError: error.message,
    });
    await this.notificationsService.send(
      job.data.userId,
      NotificationType.GENERATION_FAILED,
      'Generation Failed — Needs Fix',
      `Ticket ${job.data.ticketKey} failed after all retries: ${error.message}`,
      {
        ticketId: job.data.ticketId,
        ticketKey: job.data.ticketKey,
        jobId: job.data.generationJobId,
      },
    );
  }
}
```

**Change 4 — Remove status revert in catch block:**
```typescript
// Remove this line from the catch block:
// await this.ticketRepository.update(ticketId, { status: JiraTicketStatus.READY_FOR_GENERATION });
//
// BullMQ handles retries automatically. The onFailed hook handles the terminal NEEDS_FIX state.
// Only the GenerationJob record status should be updated inside the catch block.
```

---

### 4.6 New API Endpoints

**File:** `backend/src/jira/jira.controller.ts`

#### `POST /api/v1/jira/tickets/:id/review`
Human review decision for `REVIEW_REQUIRED` tickets.
```
Body:   { decision: 'approved' | 'rejected', comment?: string }
Guard:  ticket.status === REVIEW_REQUIRED
approved → status: GENERATION_QUEUED, enqueue generation job
rejected → status: REJECTED
```

#### `POST /api/v1/jira/tickets/:id/cancel`
Cancel any in-progress ticket.
```
Guard:  status in [READY_FOR_PARSING, PARSING, SCORING, REVIEW_REQUIRED, GENERATION_QUEUED, GENERATING]
Action: status → CANCELLED, remove BullMQ job if active
```

#### `POST /api/v1/jira/tickets/:id/reprocess`
Trigger full reprocessing.
```
Guard:  status in [GENERATED, NEEDS_FIX]
Action: clear parsedFields/scores/evaluations, status → READY_FOR_PARSING, trigger parseTicket()
```

#### `POST /api/v1/jira/tickets/:id/requeue`
Re-queue a NEEDS_FIX ticket that already has parsedFields.
```
Guard:  status === NEEDS_FIX AND parsedFields !== null
Action: status → GENERATION_QUEUED, new BullMQ job created
```

---

### 4.7 New Notification Types

**File:** `backend/src/notifications/entities/notification.entity.ts`

```typescript
PARSING_FAILED = 'parsing_failed',
SCORING_FAILED = 'scoring_failed',
REVIEW_REQUIRED = 'review_required',
TICKET_REJECTED = 'ticket_rejected',
```

---

### 4.8 New Config Keys

**File:** `backend/.env.example`

```env
PARSER_MAX_RETRIES=3
PARSER_RETRY_DELAY_MS=2000
SCORING_MAX_RETRIES=3
SCORING_RETRY_DELAY_MS=2000
SCORE_AUTO_GENERATE_THRESHOLD_PCT=80
SCORE_REVIEW_THRESHOLD_PCT=60
```

---

### 4.9 DB Migration

Create `backend/src/migrations/XXXXXX-ticket-workflow-states.ts`:

1. Add new values to `jira_ticket_status_enum`:
   `ready_for_parsing`, `scoring`, `review_required`, `generated`, `rejected`, `needs_fix`, `cancelled`, `reprocessing_required`

2. Add new columns to `jira_tickets`:
   ```sql
   ALTER TABLE jira_tickets ADD COLUMN parse_retry_count SMALLINT NOT NULL DEFAULT 0;
   ALTER TABLE jira_tickets ADD COLUMN score_retry_count SMALLINT NOT NULL DEFAULT 0;
   ALTER TABLE jira_tickets ADD COLUMN last_error TEXT;
   ALTER TABLE jira_tickets ADD COLUMN content_changed_at TIMESTAMPTZ;
   ```

3. Data migrations:
   ```sql
   UPDATE jira_tickets SET status = 'ready_for_parsing' WHERE status = 'new';
   UPDATE jira_tickets SET status = 'ready_for_parsing' WHERE status = 'updated';
   UPDATE jira_tickets SET status = 'generated'         WHERE status = 'completed';
   ```

---

## 5. Frontend Implementation

### 5.1 Ticket Status Badge

**File:** `frontend/src/components/jira/TicketStatusBadge.tsx` *(new)*

| Status | Colour | Label | Animation |
|---|---|---|---|
| `ready_for_parsing` | Blue-grey | Ready | — |
| `parsing` | Blue | Parsing... | Pulse |
| `scoring` | Purple | Scoring... | Pulse |
| `review_required` | Amber | Review Required | — |
| `generation_queued` | Indigo | Queued | — |
| `generating` | Blue | Generating... | Pulse |
| `generated` | Green | Generated | — |
| `rejected` | Red | Rejected | — |
| `needs_fix` | Orange | Needs Fix | — |
| `cancelled` | Grey | Cancelled | — |
| `reprocessing_required` | Yellow | Reprocessing | — |

---

### 5.2 Ticket Action Buttons

**File:** `frontend/src/components/jira/TicketActions.tsx` *(new)*

Render buttons based on current `ticket.status`:

| Status | Buttons |
|---|---|
| `review_required` | **Approve**, **Reject** (with optional comment) |
| `needs_fix` with parsedFields | **Reprocess**, **Re-queue** |
| `needs_fix` without parsedFields | **Reprocess** only |
| `generated` | **Reprocess** |
| `ready_for_parsing`, `parsing`, `scoring`, `generation_queued`, `generating` | **Cancel** |
| `rejected`, `cancelled` | *(no actions)* |

---

### 5.3 Ticket List / Table Updates

**File:** `frontend/src/components/jira/TicketList.tsx`

- Add `status` column using `TicketStatusBadge`
- Add filter dropdown covering all status values (grouped: Active / Terminal / Legacy)
- `requirementScorePct` shown as progress bar: green >= 80%, amber 60–79%, red < 60%
- `lastError` shown as warning icon tooltip on `needs_fix` rows
- `contentChangedAt` shown as "Content re-triggered" badge when set
- Live-poll (React Query `refetchInterval: 3000`) while any ticket in the view is in an active state

---

### 5.4 Review Required Queue

**File:** `frontend/src/components/jira/ReviewQueue.tsx` *(new)*

- Dedicated page/panel listing all `review_required` tickets
- Shows per ticket: key, summary, score %, breakdown (title/businessValue/AC/clarity), LLM improvements, revised story proposal
- **Approve** / **Reject** buttons with optional comment
- Navigation badge showing count of pending reviews

---

### 5.5 Score Breakdown Card

**File:** `frontend/src/components/jira/ScoreBreakdown.tsx` *(new)*

Reads `requirementEvaluation` from ticket:
- Circular progress indicator for overall score %
- Table: Title (0–1), Business Value (0–2), Acceptance Criteria (0–3), Clarity & Constraints (0–3)
- LLM-generated improvements list
- Revised story proposal in expandable section

---

### 5.6 Workflow Timeline

**File:** `frontend/src/components/jira/WorkflowTimeline.tsx` *(new)*

Vertical step indicator for the ticket's journey:
- Completed steps with timestamps
- Active step with spinner
- Failed/terminal steps in red with error message
- Steps derived from `status` + `contentChangedAt` + `parsedAt` + `requirementScoredAt`

---

### 5.7 Needs Fix Dashboard

**File:** `frontend/src/components/jira/NeedsFixDashboard.tsx` *(new)*

- Filtered view of all `needs_fix` tickets
- Columns: ticket key, failed stage (parsing/scoring/generation), `lastError`, retry count
- Bulk **Re-queue** (for tickets with `parsedFields`)
- Bulk **Reprocess** (for tickets without `parsedFields`)
- Badge count on sidebar navigation

---

### 5.8 Real-Time Status Hook

**File:** `frontend/src/hooks/useTicketStatus.ts` *(new)*

```typescript
const ACTIVE_STATES = [
  'ready_for_parsing', 'parsing', 'scoring',
  'generation_queued', 'generating',
];

// Polls every 3s if ticket is in an active state, stops when terminal
export function useTicketStatus(ticketId: string) {
  const isActive = ACTIVE_STATES.includes(ticket?.status);
  return useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => api.getTicketById(ticketId),
    refetchInterval: isActive ? 3000 : false,
  });
}
```

---

### 5.9 API Client Updates

**File:** `frontend/src/api/jira.ts`

```typescript
reviewTicket(id: string, decision: 'approved' | 'rejected', comment?: string): Promise<JiraTicket>
cancelTicket(id: string): Promise<JiraTicket>
reprocessTicket(id: string): Promise<JiraTicket>
requeueTicket(id: string): Promise<JiraTicket>
```

---

## 6. State Transition Guard Summary

| From | Allowed Next | Trigger |
|---|---|---|
| `READY_FOR_PARSING` | `PARSING`, `CANCELLED` | Auto-parse starts; or manual cancel |
| `PARSING` | `SCORING`, `NEEDS_FIX`, `CANCELLED` | Parse success; retry exhausted; cancel |
| `SCORING` | `GENERATION_QUEUED`, `REVIEW_REQUIRED`, `REJECTED`, `NEEDS_FIX`, `CANCELLED` | Score band routing; retry exhausted; cancel |
| `REVIEW_REQUIRED` | `GENERATION_QUEUED`, `REJECTED`, `CANCELLED` | Human approved; human rejected; cancel |
| `GENERATION_QUEUED` | `GENERATING`, `CANCELLED` | Worker picks up job; cancel |
| `GENERATING` | `GENERATED`, `NEEDS_FIX` | Generation success; all BullMQ retries exhausted |
| `GENERATED` | `REPROCESSING_REQUIRED` | Manual reprocess |
| `REPROCESSING_REQUIRED` | `READY_FOR_PARSING` | Auto-reset |
| `NEEDS_FIX` | `READY_FOR_PARSING`, `GENERATION_QUEUED` | Manual reprocess; manual re-queue |
| `REJECTED` | *(terminal)* | — |
| `CANCELLED` | *(terminal)* | — |

---

## 7. File Change Summary

### Backend

| File | Change Required |
|---|---|
| `backend/src/jira/entities/jira-ticket.entity.ts` | Add 8 statuses, 4 columns, fix score label threshold 89% → 80% |
| `backend/src/jira/jira-dedup.service.ts` | Split hasContentChanged into content/metadata, set READY_FOR_PARSING, clear fields on content change, trigger parse |
| `backend/src/parser/parser.service.ts` | Set PARSING status, add retry loop, trigger scoring on success, add enqueueParseForTickets() |
| `backend/src/requirement-scoring/requirement-scoring.service.ts` | Set SCORING status, fix threshold to 80%, route 60–79% to REVIEW_REQUIRED, route <60% to REJECTED, add retry |
| `backend/src/generator/generator-worker.processor.ts` | Use GENERATED, emit event, add onFailed hook for NEEDS_FIX, remove interim status revert |
| `backend/src/jira/jira.controller.ts` | Add /review, /cancel, /reprocess, /requeue endpoints |
| `backend/src/notifications/entities/notification.entity.ts` | Add PARSING_FAILED, SCORING_FAILED, REVIEW_REQUIRED, TICKET_REJECTED |
| `backend/src/migrations/XXXXXX-ticket-workflow-states.ts` | Enum values, 4 new columns, 3 data migrations |
| `backend/.env.example` | Add 6 config keys |

### Frontend

| File | Change Required |
|---|---|
| `frontend/src/components/jira/TicketStatusBadge.tsx` | New — status → colour/label mapping |
| `frontend/src/components/jira/TicketActions.tsx` | New — context-aware action buttons per status |
| `frontend/src/components/jira/ReviewQueue.tsx` | New — human review queue view |
| `frontend/src/components/jira/ScoreBreakdown.tsx` | New — requirement score detail card |
| `frontend/src/components/jira/WorkflowTimeline.tsx` | New — ticket journey timeline |
| `frontend/src/components/jira/NeedsFixDashboard.tsx` | New — needs fix triage dashboard |
| `frontend/src/hooks/useTicketStatus.ts` | New — live-poll hook for active statuses |
| `frontend/src/api/jira.ts` | Add review, cancel, reprocess, requeue API methods |
| `frontend/src/components/jira/TicketList.tsx` | Add status badge, score bar, status filter, live-poll |
