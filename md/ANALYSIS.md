# AI Test Case Generator - Comprehensive Code Analysis

## Overview
- **Application Type:** Jira-Integrated SaaS for AI-powered Test Case Generation
- **Architecture:** React + NestJS + FastAPI (DeepEval)
- **Database:** PostgreSQL (with TypeORM)
- **Real-time Communication:** WebSocket via Socket.io
- **Job Queue:** BullMQ + Redis

---

## Core Modules Identified

### Backend Modules (NestJS)

1. **Authentication & Authorization (auth)**
   - Register, Login, Logout
   - Password Reset/Change
   - JWT + Refresh Token strategy
   - Role-Based Access Control (RBAC)

2. **Dashboard (dashboard)**
   - KPI Summary Cards (Tickets, Test Cases, Generation Jobs, Budget)
   - Activity Feed from Audit Logs
   - Queue Health Status
   - Recent Test Cases Widget
   - Export Status Widget
   - Token Usage Trends (30-day chart)

3. **Jira Integration (jira)**
   - Ticket Sync (manual + webhook polling)
   - Project listing and configuration
   - Ticket detail retrieval with metadata
   - Deduplication of Jira tickets

4. **Test Case Generator (generator)**
   - Queue test case generation jobs
   - Batch queue operations
   - Generation progress tracking
   - Cost/token estimation
   - Status filtering (queued, running, completed, failed)

5. **Test Case Management (test-cases)**
   - List/Search/Filter test cases
   - Get test case with steps
   - Approve/Reject workflow
   - Regenerate test cases
   - Bulk operations (approve/reject/regenerate)
   - Inline editing of test cases and steps

6. **Export Pipeline (export)**
   - CSV export
   - XLSX export
   - PDF export
   - Zephyr-Xray JSON export
   - Export preview
   - Export job history
   - Module-based filtering

7. **AI Chat Assistant (chatbot)**
   - Session management
   - Intent classification
   - Message history
   - MCP adapters for Jira/Confluence
   - Context-aware responses

8. **Test Case Evaluation (evaluation)**
   - Trigger evaluation for test cases
   - DeepEval metric integration
   - Batch evaluation
   - Result tracking per run

9. **Coverage Intelligence (coverage)**
   - Coverage summary per ticket
   - Test coverage gaps
   - Generate missing test cases

10. **Settings & Configuration (settings, profile)**
    - LLM provider configuration
    - API key management
    - Budget limits
    - Feature flag management

11. **Administration (users, audit, notifications)**
    - User management (create, read, update, delete, activate)
    - Audit log browsing
    - Notification management
    - Token usage tracking

12. **Health & Metrics (health, metrics)**
    - Liveness/Readiness probes
    - Token usage analytics
    - System metrics

### Frontend Modules (React + Vite)

1. **Authentication Pages**
   - Login, Register, Forgot Password, Change Password

2. **Dashboard** 
   - KPI Cards, Token Usage Chart, Queue Health, Activity Feed, Recent Test Cases, Export Status

3. **Jira Tickets Management**
   - List synced Jira tickets
   - Filter by project, status, priority
   - Detail view with parsing status

4. **Generation Queue**
   - Monitor test case generation jobs
   - Filter by status, search by ticket key
   - Job details and failure reasons

5. **Test Cases**
   - List test cases with pagination
   - Search and filter (module, type, status)
   - Inline editing
   - Approval/Rejection workflow
   - Regeneration

6. **Exports**
   - Configure export filters
   - Preview export data
   - Download/View completed exports
   - Export history

7. **AI Chatbot**
   - Session-based conversation
   - Intent detection
   - Context from Jira/Confluence

8. **Audit Log**
   - Browse all system changes
   - Filter by user, action, resource type
   - Timestamp and details view

9. **Admin Pages**
   - User Management: CRUD operations, role assignment
   - Jira Configuration: API token, webhook setup
   - LLM Configuration: Provider selection, cost tracking
   - Budget Management: Token limits, alerts
   - Token Usage: Analytics, CSV export
   - Feature Flags: Enable/disable features

10. **Profile & Notifications**
    - User profile management
    - Password management
    - Notification preferences
    - Notification center

---

## Key Workflows Identified

### 1. Jira Ticket Ingestion
```
User clicks "Sync Jira" 
→ Backend polls Jira API
→ Deduplicates tickets
→ Stores in DB with parsed status
→ Frontend shows sync progress
```

### 2. Test Case Generation Pipeline
```
User selects tickets → Queue generation
→ BullMQ processes (parallel)
→ LLM generates test cases (with fallback)
→ Token usage tracked
→ Budget checked
→ Results stored with generation metadata
→ WebSocket updates frontend in real-time
```

### 3. Test Case Review & Approval
```
QA Lead views test case
→ Reviews steps & acceptance criteria
→ Approve/Reject/Regenerate
→ If approved → Test case finalized
→ If rejected → Feedback stored, can regenerate
→ Audit trail recorded
```

### 4. Export Pipeline
```
User configures export (filters, format)
→ Preview shows sample data
→ Submit export job
→ BullMQ processes async
→ File generated (CSV/XLSX/PDF/JSON)
→ Download link provided
→ Export history tracked
```

### 5. Evaluation (Quality Assurance)
```
QA Lead selects test cases
→ Trigger evaluation
→ DeepEval metrics computed
→ Results stored per run
→ Quality scores displayed
→ Can view detailed results per test case
```

### 6. Coverage Intelligence
```
User views coverage summary per ticket
→ Shows % of requirements covered
→ Identifies gaps
→ Generate missing test cases
→ Coverage updated
```

---

## Data Models (Entities)

- **User:** ID, email, name, password_hash, role, created_at, updated_at
- **JiraTicket:** ID, key, project, summary, description, status, parsed_at, synced_at
- **TestCase:** ID, jira_ticket_id, title, status (draft/approved/rejected/archived), steps[], module, type, priority
- **TestStep:** ID, test_case_id, action, expected_result, test_data, order
- **GenerationJob:** ID, ticket_id, status, started_at, completed_at, token_usage, cost, error_message
- **ExportJob:** ID, format, status, created_by, filters, file_path, completed_at
- **EvaluationRun:** ID, test_case_ids[], status, metrics, completed_at
- **AuditLog:** ID, user_id, action, resource_type, resource_id, old_value, new_value, timestamp
- **ChatSession:** ID, user_id, messages[], created_at
- **TokenUsage:** ID, user_id, llm_provider, tokens_used, cost, date

---

## Role-Based Features

### Admin
- Full access to all features
- User management
- System configuration (Jira, LLM, Budget, Feature Flags)
- Audit log viewing
- Budget overrides

### QA Lead
- Test case approval/rejection
- Generation queue management
- Evaluation triggering
- Export configuration
- Coverage review

### QA Tester
- Test case viewing and editing
- Generation queuing
- Export viewing
- Ticket parsing approval

### Viewer/Guest
- Read-only access
- No mutation permissions
- Can view dashboards and reports

---

## Non-Functional Requirements Identified

1. **Performance:** p95 < 300ms for list views with pagination
2. **Loading States:** Skeleton loaders for requests > 200ms
3. **Accessibility:** WCAG 2.2 AA compliance ([ADR 0001](../docs/adr/0001-development-standards.md))
4. **Theming:** Dark/Light mode support
5. **Keyboard Navigation:** Full keyboard accessibility
6. **Audit Trail:** Every mutation recorded with user, timestamp, old/new values
7. **Real-time Updates:** WebSocket for generation progress, evaluation results
8. **Cost Tracking:** Token usage and cost estimation
9. **Scalability:** BullMQ for job queue, horizontal scaling ready
10. **Error Handling:** Graceful fallbacks, user-friendly error messages

