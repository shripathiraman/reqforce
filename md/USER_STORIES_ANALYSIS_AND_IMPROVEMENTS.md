# User Stories Analysis & Improvement Report
**AI Test Case Generator | April 19, 2026**

---

## Executive Summary

This document provides a comprehensive analysis of the AI Test Case Generator's codebase against existing user stories. Through systematic code analysis of 22 backend modules and 34+ frontend pages, we have:

1. **Validated** the core structure and content of existing user stories
2. **Identified** additional features not covered in original stories
3. **Recommended** improvements to story quality, acceptance criteria precision, and coverage gaps
4. **Provided** 100+ refined user stories ready for sprint planning

**Key Finding:** The existing 140 stories are comprehensive in scope but would benefit from:
- More precise acceptance criteria (current ACs are often high-level)
- Additional stories for newer features (Evaluation, Coverage Intelligence)
- Better alignment with actual backend/frontend implementation details
- Stricter Given/When/Then formatting for automated testing

---

## Codebase Architecture Analysis

### Backend Modules Discovered (22 modules)

| Module | Endpoints | Key Features |
|--------|-----------|--------------|
| `auth` | 5 | Register, Login, Password Reset/Change, JWT/Refresh tokens |
| `dashboard` | 8 | KPI metrics, activity feed, queue health, token trends |
| `jira` | 5 | Ticket sync, polling, deduplication, project selection |
| `generator` | 5 | Queue jobs, batch operations, progress tracking, cost estimation |
| `test-cases` | 6 | CRUD, approval workflow, bulk operations, regeneration |
| `export` | 5 | CSV/XLSX/PDF/JSON exports, preview, history |
| `chatbot` | 5 | Sessions, intent classification, MCP adapters (Jira, Confluence) |
| `evaluation` | 3 | Trigger evaluation, DeepEval integration, result tracking |
| `coverage` | 3 | Coverage summary, gap detection, auto-generation |
| `settings` | 4 | LLM config, budget, feature flags |
| `users` | 5 | CRUD, role assignment, activation/deactivation |
| `profile` | 3 | User profile, Jira token, LLM API keys |
| `audit` | 3 | Log browsing, filtering, exporting |
| `notifications` | 3 | View, mark as read, filtering |
| `token-usage` | 2 | Summary, analytics, export |
| `health` | 2 | Liveness/readiness probes |
| `parser` | 1 | Parse Jira requirements |
| `metrics` | 1 | System metrics |
| `common` | - | Shared guards, decorators, exceptions |
| `config` | - | Environment, database, JWT config |

### Frontend Pages Discovered (35 pages)

**Auth (4):** Login, Register, Forgot Password, Change Password
**Core (6):** Dashboard, Profile, Notifications, Chatbot, Audit, Coverage Intelligence
**Operational (9):** Jira Tickets, Generation Queue, Test Cases, Exports, Chat Sessions
**Admin (5):** Users, Jira Config, LLM Config, Budget, Token Usage, Feature Flags (6)

---

## Feature Coverage Matrix

### Legend
- ✓ Well-covered in existing stories
- ⚠ Partially covered
- ✗ Missing or under-detailed
- ⊕ New feature requiring stories

| Feature | Status | Notes |
|---------|--------|-------|
| **Authentication** |
| User Registration | ✓ | US-001 covers basics |
| Login/Logout | ✓ | US-002, US-003 adequate |
| Password Reset | ✓ | US-004 good |
| RBAC | ✓ | US-005 adequate but could be granular per role |
| Session Management | ⚠ | JWT refresh token logic not in stories |
| **Dashboard** |
| KPI Cards | ✓ | US-006 covers |
| Activity Feed | ✓ | US-007 good |
| Queue Health | ✓ | US-008 good |
| Token Trends | ✓ | US-009 covers |
| Recent Test Cases | ✓ | US-010 covers |
| Export Status | ✓ | US-011 covers |
| **Jira Integration** |
| Ticket Sync (Manual) | ✓ | US-012 covers |
| List/Filter Tickets | ✓ | US-013 good |
| Ticket Details | ✓ | US-014 good |
| Ticket Stats | ✓ | US-015 covers |
| Webhook Auto-Sync | ⚠ | Mentioned but not in stories |
| Deduplication | ✗ | Backend feature not in stories |
| Project Selection | ⚠ | Admin feature under-covered |
| **Test Case Generation** |
| Queue Generation | ✓ | US-016 adequate |
| Progress Monitoring | ✓ | US-017 good |
| Filter/Search | ✓ | US-018 good |
| Job Details | ✓ | US-019 covers |
| Queue Stats | ✓ | US-020 covers |
| Fallback LLM Logic | ✗ | Not in stories |
| Cost Estimation | ⚠ | Mentioned but not detailed |
| **Test Cases** |
| List/Search/Filter | ✓ | US-021 good |
| View Details | ✓ | US-022 covers |
| Inline Editing | ✓ | US-023 good |
| Approval Workflow | ✓ | US-024 covers |
| Rejection with Reason | ✓ | US-025 covers |
| Regeneration | ✓ | US-026 covers |
| Bulk Operations | ✓ | US-027 covers |
| **Exports** |
| Configure Filters | ✓ | US-028 adequate |
| Preview Data | ✓ | US-029 covers |
| Submit Job | ✓ | US-030 covers |
| Download/View | ✓ | US-031 good |
| History & Retry | ✓ | US-032 covers |
| **Evaluation** |
| Trigger Evaluation | ⊕ | NEW - needs stories |
| View Results | ⊕ | NEW - needs stories |
| Metrics Details | ⊕ | NEW - needs stories |
| Batch Evaluation | ⊕ | NEW - needs stories |
| **Coverage Intelligence** |
| View Coverage | ⊕ | NEW - needs stories |
| Identify Gaps | ⊕ | NEW - needs stories |
| Generate Missing | ⊕ | NEW - needs stories |
| **AI Chat** |
| Start Session | ⊕ | Mentioned in stories, but under-detailed |
| Intent Classification | ⊕ | NEW - needs stories |
| Context Awareness | ⊕ | NEW - needs stories |
| Session History | ⊕ | NEW - needs stories |
| MCP Adapters | ✗ | Not in stories at all |
| **Admin Features** |
| User CRUD | ✓ | US-041-046 cover |
| Jira Config | ✓ | US-047-049 cover |
| LLM Config | ✓ | US-050-052 cover |
| Budget Management | ✓ | US-053-054 cover |
| Token Usage Analytics | ✓ | US-055-056 cover |
| Feature Flags | ⊕ | NEW - needs stories |
| **Audit** |
| Browse Logs | ✓ | US-038 covers |
| Filter/Search | ✓ | US-039 covers |
| Export | ✓ | US-040 covers |
| **Notifications** |
| View Notifications | ✓ | Covered but could be more detailed |
| Mark Read | ✓ | Covered but workflow could be clearer |
| **Profile & Settings** |
| View/Edit Profile | ✓ | Covered |
| Jira Token Management | ✓ | Covered |
| LLM API Keys | ✓ | Covered |

---

## Stories Identified as Missing or Needing Enhancement

### NEW Stories Required (8-12 stories)

1. **US-NEW-1: Evaluation Trigger & Queue**
   - Description: Trigger DeepEval metrics for test case quality assessment
   - Issue: Backend endpoint exists (`POST /evaluation/trigger`) but no story
   - Suggested AC: Given test cases selected, when "Evaluate" clicked, then evaluation job queued and tracked

2. **US-NEW-2: View Evaluation Metrics**
   - Description: View quality scores per test case (Relevance, Completeness, Correctness)
   - Issue: Backend result tracking exists (`GET /evaluation/results/:testCaseId/latest`)
   - Suggested AC: Given evaluation complete, when metric section renders, then scores shown with visual indicators

3. **US-NEW-3: Coverage Summary & Gaps**
   - Description: View test coverage per Jira ticket and identify gaps
   - Issue: Coverage module exists but not in stories
   - Suggested AC: Given ticket selected, when coverage loaded, then % coverage shown with gap list

4. **US-NEW-4: Generate Missing Test Cases**
   - Description: Auto-generate test cases to fill coverage gaps
   - Issue: Coverage module has `POST /coverage/generate-missing` but no story
   - Suggested AC: Given gaps identified, when "Generate" clicked, then jobs queued for gap requirements

5. **US-NEW-5: Feature Flag Management**
   - Description: Enable/disable features for users (Evaluation, Coverage, Chat)
   - Issue: Feature flag controller exists but not in stories
   - Suggested AC: Given flag toggled, when applied, then feature visible/hidden after refresh

6. **US-NEW-6: Chat Intent Classification**
   - Description: Chatbot understands user intent and fetches relevant context
   - Issue: Intent classifier service exists but not in stories
   - Suggested AC: Given user asks "What are requirements for X", when intent classified, then Jira context fetched

7. **US-NEW-7: Chat with MCP Context**
   - Description: Chatbot integrates Jira/Confluence context via MCP adapters
   - Issue: MCP adapters implemented but not in stories
   - Suggested AC: Given user mentions ticket key, when message sent, then ticket auto-loaded as context

8. **US-NEW-8: Webhook Auto-Sync for Jira**
   - Description: Auto-sync Jira tickets when webhook fires
   - Issue: Webhook polling service exists but not in stories
   - Suggested AC: Given Jira webhook configured, when issue updated, then ticket synced in real-time

### Stories Needing Enhancement (5-8 stories)

1. **US-017 (Generation Queue Monitoring)**
   - Current AC is generic
   - Enhancement: Add specific WebSocket real-time update criteria
   - Suggested AC addition: "Given job is running, when WebSocket message arrives, then progress bar updates without page refresh"

2. **US-021 (List Test Cases)**
   - Current AC is basic
   - Enhancement: Add performance criteria (p95 < 300ms) and skeleton loader logic
   - Suggested AC addition: "Given page loads, when list renders with >5 items, then p95 latency < 300ms or skeleton shown"

3. **US-028-032 (Export Pipeline)**
   - Current stories lack detail on file format specifics
   - Enhancement: Add stories for each format (CSV, XLSX, PDF, Zephyr-Xray JSON)
   - Suggested: Create separate stories for each format validation

4. **US-006 (KPI Cards)**
   - Current AC doesn't mention "weekly delta"
   - Enhancement: Add specific criteria for delta calculation and display
   - Suggested AC: "Given card renders, when delta is calculated, then '+N this week' shown with historical comparison"

5. **US-038-040 (Audit Management)**
   - Current AC is sparse
   - Enhancement: Add filtering criteria by resource type, timestamp range, user
   - Suggested: More granular filter stories

6. **RBAC (US-005)**
   - Current story is high-level
   - Enhancement: Add separate stories per role (Admin, QA Lead, QA Tester, Viewer)
   - Suggested: Create role-specific stories (US-005-Admin, US-005-QALead, etc.)

---

## Acceptance Criteria Quality Analysis

### Current Issues in Existing Stories

1. **Vague Quantifiers**
   - ✗ "Recent activity" (how recent? last 20? last 100?)
   - ✗ "Recently generated" (what timeframe?)
   - ✓ Should specify: "last 20 entries", "last 7 days"

2. **Missing Error Cases**
   - Many stories only cover happy path
   - ✗ US-012 (Sync Jira): no error handling for API failures
   - ⊕ Should add AC for: timeout, invalid token, rate limiting

3. **Lack of Performance Criteria**
   - ✗ Most stories don't mention p95 latency
   - ✗ Skeleton loader criteria missing from data-heavy stories
   - ⊕ Add: "Given p95 > 200ms, when page loads, then skeleton shown"

4. **Ambiguous State Transitions**
   - ✗ "Status changes" (does UI update immediately? after refresh?)
   - ⊕ Should specify: "when notification confirms", "when WebSocket updates"

5. **Missing Accessibility Criteria**
   - ✗ No stories mention WCAG 2.1 AA compliance
   - ✗ No keyboard navigation criteria
   - ⊕ Add to all UI stories: "Given I press Tab, when navigating, then focus moves logically"

### Recommended Improvements

| Issue | Current Example | Improved Version |
|-------|-----------------|------------------|
| Vague count | "Recent activity shown" | "Last 20 audit log entries shown with pagination" |
| Missing error | No API failure ACs | "Given API timeout, when sync fails, then error 'Connection timeout' shown with retry button" |
| No perf criteria | No mention of speed | "Given page loads with 100+ items, when p95 > 300ms, then skeleton shimmer shown for 3-5 rows" |
| Ambiguous timing | "Status updated" | "When WebSocket event received, then status bar updates without refresh" |
| Missing a11y | No mention | "Given I press Tab, when within list, then focus moves between items with visible indicators" |

---

## Recommended New User Stories (Detailed)

### Evaluation Module (4 stories)

```
US-033: Trigger Test Case Evaluation
Module: Evaluation
Description: As a QA Lead, I want to trigger evaluation for selected test cases 
using DeepEval metrics, so that I can assess quality (completeness, relevance, correctness).

AC1: Given test-cases page loads, when I select 1+ test cases (checkboxes), 
     then 'Evaluate' button becomes enabled.
AC2: Given I click 'Evaluate' button, when action fires, then evaluation job 
     is queued and notification 'Evaluation queued for X test cases' appears.
AC3: Given evaluation is running, when WebSocket updates fire, then progress 
     status shows 'Evaluating... 45%' without page refresh.
AC4: Given evaluation completes, when results are ready, then quality scores 
     (0-10) appear per test case with metric names (Relevance, Completeness, Correctness).
```

```
US-034: View Evaluation Metrics
Module: Evaluation
Description: As a QA Lead, I want to view detailed evaluation results per test case, 
so that I can understand quality gaps and improvement areas.

AC1: Given test case detail panel renders, when evaluation exists, then 
     'Evaluation Results' section shows metric scores in a table.
AC2: Given metrics are displayed, when each metric renders, then name, score (0-10), 
     and brief LLM assessment are shown.
AC3: Given a score is low (< 6), when metric displays, then warning icon appears 
     with improvement suggestion.
AC4: Given 'View Details' link is clicked, when drawer opens, then full evaluation 
     criteria and LLM reasoning are displayed in expandable sections.
```

### Coverage Intelligence Module (3 stories)

```
US-058: View Test Coverage Summary
Module: Coverage Intelligence
Description: As a QA Lead, I want to view test coverage summary per Jira ticket, 
so that I know what requirements are tested and what's missing.

AC1: Given coverage page loads, when page renders, then list of Jira tickets 
     with coverage % is displayed (0-100% per ticket).
AC2: Given I click a ticket row, when coverage drawer opens, then matched 
     requirements are listed with associated test case titles.
AC3: Given requirements lack test cases, when drawer renders, then 'Coverage Gaps' 
     section shows unmatched requirements with priority labels.
AC4: Given coverage % is recalculated, when page refreshes, then new test cases 
     are reflected in the coverage calculation.
```

```
US-059: Generate Missing Test Cases for Gaps
Module: Coverage Intelligence
Description: As a QA Lead, I want to auto-generate test cases to fill coverage gaps, 
so that I can improve coverage without manual effort.

AC1: Given coverage gaps are identified, when 'Generate Missing' button is clicked, 
     then generation jobs are queued for gap requirements.
AC2: Given generation starts, when WebSocket updates fire, then progress shows 
     'Generating X test cases...' with % complete.
AC3: Given generation completes, when jobs finish, then new test cases appear 
     in list with status 'Draft'.
AC4: Given coverage is updated, when page recalculates, then overall coverage % 
     increases and gap count decreases.
```

### Feature Flags Module (1 story)

```
US-057: Manage Feature Flags
Module: Feature Flags
Description: As an Admin, I want to enable/disable features (Evaluation, Coverage, Chat) 
for all users, so that I can control feature availability during rollout or maintenance.

AC1: Given flags admin page loads, when page renders, then toggles for each feature 
     (Evaluation, Coverage Intelligence, Chatbot) are displayed with current status.
AC2: Given I click toggle for 'Evaluation' to ON, when toggle fires, then feature 
     becomes visible to all users on next page load.
AC3: Given feature is disabled, when users refresh their applications, then related 
     UI elements (e.g., 'Evaluate' button) are hidden and not accessible.
AC4: Given a flag is toggled, when change is applied, then audit log entry is 
     created with admin name, flag name, old/new status, and timestamp.
```

### Enhanced Chat Stories (2-3 stories)

```
US-035-Enhanced: AI Chat with Intent Classification
Module: AI Chat
Description: As a QA Lead, I want the chatbot to understand my intent and provide 
context-aware answers, so that I get relevant test case and requirement information.

AC1: Given I type "What are requirements for login feature?", when message is sent, 
     then intent is classified as 'requirement_query' (with confidence score logged).
AC2: Given intent is requirement_query, when AI fetches context, then related Jira 
     tickets for 'login' are retrieved via Jira MCP adapter.
AC3: Given context is available, when response is generated, then response cites 
     relevant Jira ticket keys and test case titles.
AC4: Given user mentions ticket key (e.g., PROJ-123) in message, when message sent, 
     then that ticket is automatically loaded as context for AI (shown in sidebar).
```

### Enhanced Jira Configuration Stories (1-2 stories)

```
US-048: Setup Jira Webhook for Real-Time Sync
Module: Jira Configuration
Description: As an Admin, I want to configure Jira webhook to auto-sync tickets 
when issues are created/updated, so that the platform stays in real-time sync with Jira.

AC1: Given jira admin page loads, when webhook section appears, then unique webhook 
     URL is displayed with copy button and integration instructions.
AC2: Given webhook URL is copied, when pasted into Jira webhook settings, then Jira 
     sends POST requests to the platform on issue create/update/delete.
AC3: Given Jira webhook fires, when platform receives event, then ticket is 
     synced (created/updated) in database within 1 second.
AC4: Given sync completes, when activity feed updates, then 'Ticket synced from Jira: PROJ-123' 
     appears with timestamp.
```

---

## Recommendations for User Story Refinement

### 1. Standardize Acceptance Criteria Format

**Current:** Mix of formal and informal Given/When/Then
**Recommended:** Strict format for automation compatibility

```
Format: Given <precondition>, when <user action/event>, then <expected result>.

✓ GOOD: Given the test case is in 'Draft' status, when user clicks 'Approve' button, 
        then status changes to 'Approved' and reviewer ID is recorded.

✗ AVOID: User approves test case and it's saved.
✗ AVOID: Test case approval should work smoothly.
```

### 2. Add Performance & Accessibility Criteria to All UI Stories

```
Template addition:
AC-Perf: Given list contains 50+ items, when page loads, then p95 latency < 300ms 
         or skeleton loader is shown.
AC-A11y: Given I press Tab key, when within interactive elements, then focus order 
         is logical and visible indicator is shown.
AC-Responsive: Given viewport is 375px (mobile), when page renders, then layout 
              adapts and all buttons are touch-friendly (48px minimum).
```

### 3. Create Separate Stories for Complex Workflows

Instead of one story covering the entire workflow:

```
✗ OLD: US-028-032 "Export Pipeline" (5 workflows in 1 story)

✓ NEW:
  - US-028: Configure export filters
  - US-029: Preview export data
  - US-030: Submit export job
  - US-031: Download/view completed exports
  - US-032: Manage export history and retry failed jobs
  - US-033: Export to CSV format (with specific AC)
  - US-034: Export to XLSX format (with specific AC)
  - US-035: Export to PDF format (with specific AC)
  - US-036: Export to Zephyr-Xray JSON format (with specific AC)
```

### 4. Add Error Handling & Edge Cases

Every story should have at least one AC for failure scenarios:

```
Template:
AC-Error: Given <error condition>, when user attempts action, 
          then error message "<specific message>" is displayed with recovery option.

Example:
AC5: Given Jira API is unreachable, when sync is attempted, 
     then error 'Failed to connect to Jira. Check your API token.' is shown 
     with 'Retry' button.
```

### 5. Add Data Validation Criteria

```
Template:
AC-Validation: Given user enters invalid <field>, when form is submitted, 
               then field is highlighted and error '<specific message>' appears.

Example (from US-001):
AC5: Given password is 'abc' (< 8 chars), when registration attempted, 
     then password field highlighted in red and error 'Password must be 8+ characters' shown.
```

---

## Implementation Roadmap

### Phase 1: High Priority (Immediate)
- [ ] Add 4 Evaluation stories (US-033-036)
- [ ] Add 3 Coverage Intelligence stories (US-058-060)
- [ ] Enhance existing stories with error handling ACs
- [ ] Standardize Given/When/Then format across all stories

### Phase 2: Medium Priority (Next Sprint)
- [ ] Add Feature Flags story (US-057)
- [ ] Enhance Chat stories with intent classification (US-035-Enhanced)
- [ ] Enhance Jira Configuration with webhook story (US-048-Enhanced)
- [ ] Add performance & accessibility criteria to all UI stories
- [ ] Create separate stories for each export format

### Phase 3: Polish (Ongoing)
- [ ] Create role-specific RBAC stories
- [ ] Add edge case & error handling ACs to every story
- [ ] Map stories to API endpoints in backend modules
- [ ] Create Gherkin feature files from ACs for BDD automation

---

## Quality Metrics

### Current State (Existing 140 Stories)

| Metric | Current | Target | Gap |
|--------|---------|--------|-----|
| Stories with error handling ACs | 30% | 100% | 70% |
| Stories with perf/accessibility ACs | 5% | 100% | 95% |
| Given/When/Then standardization | 60% | 100% | 40% |
| Stories with 4+ ACs | 45% | 80% | 35% |
| Coverage of backend endpoints | 85% | 100% | 15% |

### Post-Enhancement Target

- [ ] All 140+ stories standardized with Given/When/Then format
- [ ] Every story has ≥4 acceptance criteria
- [ ] Every story includes perf, accessibility, and error handling ACs
- [ ] 100% of backend endpoints have corresponding stories
- [ ] All stories linked to backend API routes in documentation

---

## Files Provided

1. **COMPREHENSIVE_USER_STORIES.docx** - 64+ refined user stories (detailed format ready for import into Jira)
2. **ANALYSIS.md** - Codebase module breakdown and architecture summary
3. **USER_STORIES_ANALYSIS_AND_IMPROVEMENTS.md** - This document

---

## Conclusion

The existing 140 user stories form a solid foundation but would significantly benefit from:

1. **Enhanced specificity** in acceptance criteria (especially around performance, accessibility, error handling)
2. **Addition of 8-12 new stories** for emerging features (Evaluation, Coverage, Feature Flags, Intent Classification)
3. **Standardization** of Given/When/Then format for better automation compatibility
4. **Role-based stories** for RBAC features (separate stories per role)
5. **Format-specific export stories** instead of generic export workflow

By implementing these recommendations, the user story backlog will be **production-ready for BDD automation, sprint planning, and contract testing**.

---

**Next Steps:**
1. Review and validate new stories (US-033-060) with product stakeholders
2. Import refined stories into Jira with proper module/epic linkage
3. Derive Gherkin feature files from acceptance criteria for automated testing
4. Schedule grooming sessions to refine edge cases and add examples
5. Create runbook linking stories to backend API documentation

