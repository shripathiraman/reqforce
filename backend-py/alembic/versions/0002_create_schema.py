"""Create the application tables on a database that does not have them.

Revision 0001 is empty, because the legacy NestJS backend used to create the tables. This
revision creates the same schema. A database that NestJS already set up is left unchanged.

Constraint and index names are the ones TypeORM generated, so that later migrations can refer
to them by name on both kinds of database.

Revision ID: 0002_create_schema
Revises: 0001_baseline
Create Date: 2026-12-29
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_create_schema"
down_revision: str | None = "0001_baseline"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "app_configs",
    "audit_logs",
    "chat_messages",
    "chat_sessions",
    "evaluation_results",
    "evaluation_runs",
    "export_jobs",
    "generation_jobs",
    "hitl_reviews",
    "jira_projects",
    "jira_tickets",
    "jira_webhooks",
    "module_coverage",
    "notifications",
    "project_members",
    "project_scoring_configs",
    "requirement_workflow_states",
    "scoring_config_versions",
    "scoring_templates",
    "tenants",
    "test_cases",
    "test_steps",
    "ticket_coverage",
    "token_usage",
    "users",
)

ENUMS = (
    "audit_logs_action_type_enum",
    "audit_logs_entity_type_enum",
    "chat_messages_intent_enum",
    "chat_messages_role_enum",
    "evaluation_runs_status_enum",
    "export_jobs_format_enum",
    "export_jobs_status_enum",
    "generation_jobs_status_enum",
    "hitl_reviews_decision_enum",
    "hitl_reviews_status_enum",
    "jira_tickets_status_enum",
    "notifications_type_enum",
    "requirement_workflow_states_current_node_enum",
    "requirement_workflow_states_status_enum",
    "tenants_plan_enum",
    "tenants_status_enum",
    "test_cases_priority_enum",
    "test_cases_status_enum",
    "test_cases_type_enum",
    "token_usage_action_type_enum",
    "token_usage_provider_enum",
    "token_usage_related_entity_type_enum",
    "token_usage_status_enum",
    "users_role_enum",
    "users_status_enum",
)

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE audit_logs_action_type_enum AS ENUM ('login', 'generate', 'approve', 'reject', 'edit', 'new', 'delete', 'regenerate', 'export', 'config_change', 'user_create', 'user_update', 'parse', 'password_changed', 'integration_connected', 'template_create', 'template_update', 'template_delete', 'scoring_config_update', 'scoring_config_rollback');
CREATE TYPE audit_logs_entity_type_enum AS ENUM ('test_case', 'test_step', 'jira_ticket', 'user', 'settings', 'configuration', 'export', 'template', 'scoring_config');
CREATE TYPE chat_messages_intent_enum AS ENUM ('query', 'action', 'jira', 'general');
CREATE TYPE chat_messages_role_enum AS ENUM ('user', 'assistant', 'system', 'tool');
CREATE TYPE evaluation_runs_status_enum AS ENUM ('queued', 'processing', 'completed', 'failed');
CREATE TYPE export_jobs_format_enum AS ENUM ('csv', 'excel', 'pdf', 'zephyr');
CREATE TYPE export_jobs_status_enum AS ENUM ('queued', 'processing', 'completed', 'failed');
CREATE TYPE generation_jobs_status_enum AS ENUM ('queued', 'processing', 'completed', 'failed', 'cancelled');
CREATE TYPE hitl_reviews_decision_enum AS ENUM ('approved', 'rejected', 'requested_changes');
CREATE TYPE hitl_reviews_status_enum AS ENUM ('pending', 'resolved', 'expired');
CREATE TYPE jira_tickets_status_enum AS ENUM ('ready_for_parsing', 'parsing', 'scoring', 'review_required', 'generation_queued', 'generating', 'generated', 'rejected', 'needs_fix', 'cancelled', 'reprocessing_required', 'new', 'updated', 'completed', 'ready_for_generation', 'skipped');
CREATE TYPE notifications_type_enum AS ENUM ('ticket_detected', 'generation_complete', 'generation_failed', 'approval_needed', 'budget_alert', 'export_ready', 'test_case_approved', 'test_case_rejected', 'parsing_failed', 'scoring_failed', 'review_required', 'ticket_rejected', 'hitl_review_required');
CREATE TYPE requirement_workflow_states_current_node_enum AS ENUM ('extract', 'parse', 'score', 'hitl_review', 'generate', 'evaluate', 'export', 'error_handler', 'completed');
CREATE TYPE requirement_workflow_states_status_enum AS ENUM ('running', 'waiting_hitl', 'completed', 'failed');
CREATE TYPE tenants_plan_enum AS ENUM ('standard', 'premium');
CREATE TYPE tenants_status_enum AS ENUM ('active', 'suspended', 'trial');
CREATE TYPE test_cases_priority_enum AS ENUM ('high', 'medium', 'low');
CREATE TYPE test_cases_status_enum AS ENUM ('pending_review', 'approved', 'rejected', 'archived');
CREATE TYPE test_cases_type_enum AS ENUM ('positive', 'negative', 'boundary', 'edge_case');
CREATE TYPE token_usage_action_type_enum AS ENUM ('parsing', 'generation', 'test_case_evaluation', 'coverage_analysis', 'chatbot_query', 'chatbot_action', 'chatbot_jira', 'requirement_scoring');
CREATE TYPE token_usage_provider_enum AS ENUM ('openai', 'groq', 'testleaf', 'gemini', 'anthropic');
CREATE TYPE token_usage_related_entity_type_enum AS ENUM ('ticket', 'test_case', 'chat_session');
CREATE TYPE token_usage_status_enum AS ENUM ('success', 'failed', 'timeout');
CREATE TYPE users_role_enum AS ENUM ('admin', 'qa_lead', 'qa_tester', 'viewer');
CREATE TYPE users_status_enum AS ENUM ('pending', 'active', 'inactive', 'suspended', 'deleted');

CREATE TABLE app_configs (
    key varchar NOT NULL,
    value jsonb NOT NULL,
    description varchar,
    "updatedBy" varchar,
    "createdAt" timestamp DEFAULT now() NOT NULL,
    "updatedAt" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_25cc0d867a0a6854c68e43224d0" PRIMARY KEY (key)
);

CREATE TABLE audit_logs (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    user_name varchar(255) DEFAULT 'System' NOT NULL,
    user_role varchar(50) NOT NULL,
    action_type audit_logs_action_type_enum NOT NULL,
    entity_type audit_logs_entity_type_enum NOT NULL,
    entity_id varchar(255),
    before_snapshot jsonb,
    after_snapshot jsonb,
    ip_address varchar(45),
    user_agent varchar(500),
    created_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY (id)
);

CREATE TABLE chat_messages (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    session_id uuid NOT NULL,
    role chat_messages_role_enum NOT NULL,
    content text NOT NULL,
    intent chat_messages_intent_enum,
    tool_calls jsonb,
    tool_results jsonb,
    tokens_used integer DEFAULT 0 NOT NULL,
    feedback_rating varchar(20),
    feedback_comment text,
    feedback_given_at timestamptz,
    langfuse_trace_id varchar(100),
    tenant_id uuid DEFAULT '00000000-0000-0000-0000-000000000001' NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_40c55ee0e571e268b0d3cd37d10" PRIMARY KEY (id)
);

CREATE TABLE chat_sessions (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    title varchar(255) DEFAULT 'New Chat' NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    context_metadata jsonb,
    tenant_id uuid DEFAULT '00000000-0000-0000-0000-000000000001' NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_efc151a4aafa9a28b73dedc485f" PRIMARY KEY (id)
);

CREATE TABLE evaluation_results (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    run_id uuid NOT NULL,
    test_case_id uuid NOT NULL,
    test_case_ref varchar(100),
    title varchar(500),
    metrics jsonb NOT NULL,
    overall_score numeric(5,4) NOT NULL,
    passed boolean NOT NULL,
    cost_euro numeric(10,6) DEFAULT '0' NOT NULL,
    eval_duration_ms integer DEFAULT 0 NOT NULL,
    model_used varchar(100),
    prompt_tokens integer DEFAULT 0 NOT NULL,
    completion_tokens integer DEFAULT 0 NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_c621da2265b8bed07a44a5d5fa6" PRIMARY KEY (id)
);

CREATE TABLE evaluation_runs (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    status evaluation_runs_status_enum DEFAULT 'queued' NOT NULL,
    metric_set varchar(20) DEFAULT 'lite' NOT NULL,
    test_case_count integer NOT NULL,
    passed_count integer DEFAULT 0 NOT NULL,
    failed_count integer DEFAULT 0 NOT NULL,
    average_score numeric(5,4),
    estimated_cost_euro numeric(10,6) DEFAULT '0' NOT NULL,
    actual_cost_euro numeric(10,6) DEFAULT '0' NOT NULL,
    requested_by uuid,
    error_message text,
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_fbeb1f5d29c74ecda426e2e98f5" PRIMARY KEY (id)
);

CREATE TABLE export_jobs (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    format export_jobs_format_enum NOT NULL,
    status export_jobs_status_enum DEFAULT 'queued' NOT NULL,
    filters jsonb,
    test_case_count integer DEFAULT 0 NOT NULL,
    file_path varchar(500),
    file_name varchar(255),
    export_name varchar(255),
    file_size bigint,
    error_message text,
    completed_at timestamptz,
    created_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_3044ce6f1c6af24058ee609e063" PRIMARY KEY (id)
);

CREATE TABLE generation_jobs (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    ticket_id uuid NOT NULL,
    user_id uuid NOT NULL,
    status generation_jobs_status_enum DEFAULT 'queued' NOT NULL,
    progress jsonb,
    options jsonb,
    error_message text,
    retry_count integer DEFAULT 0 NOT NULL,
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_6b6b705e0fed45c8440c1d7d637" PRIMARY KEY (id)
);

CREATE TABLE hitl_reviews (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    workflow_state_id uuid NOT NULL,
    jira_ticket_id uuid NOT NULL,
    initial_score double precision,
    requirement_snapshot jsonb,
    assigned_to uuid NOT NULL,
    status hitl_reviews_status_enum DEFAULT 'pending' NOT NULL,
    decision hitl_reviews_decision_enum,
    decision_reason text,
    decided_by uuid,
    decided_at timestamptz,
    expires_at timestamptz,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_ff60269b81aae76cb35690dff51" PRIMARY KEY (id)
);

CREATE TABLE jira_projects (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    project_key varchar(50) NOT NULL,
    project_name varchar(255) NOT NULL,
    polling_enabled boolean DEFAULT true NOT NULL,
    allowed_issue_types jsonb DEFAULT '[]' NOT NULL,
    trigger_statuses jsonb DEFAULT '[]' NOT NULL,
    sync_mode varchar DEFAULT 'manual' NOT NULL,
    fields_to_extract jsonb DEFAULT '[]' NOT NULL,
    conditions jsonb DEFAULT '[]' NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_5070095b35bd7932c852fb6bce9" PRIMARY KEY (id),
    CONSTRAINT "UQ_55c3ea76dcc049eed7016077f55" UNIQUE (project_key)
);

CREATE TABLE jira_tickets (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    jira_key varchar(50) NOT NULL,
    jira_id varchar(100) NOT NULL,
    project_id uuid NOT NULL,
    summary varchar(500) NOT NULL,
    description text,
    jira_status varchar(100),
    priority varchar(100),
    issue_type varchar(100),
    assignee varchar(255),
    reporter varchar(255),
    story_points double precision,
    labels jsonb,
    custom_fields jsonb,
    raw_content jsonb,
    parsed_fields jsonb,
    module varchar(255),
    sprint_id varchar(100),
    acceptance_criteria jsonb,
    status jira_tickets_status_enum DEFAULT 'new' NOT NULL,
    fetched_at timestamptz,
    parsed_at timestamptz,
    fetched_by uuid,
    requirement_score smallint,
    requirement_score_pct smallint,
    requirement_scored_at timestamptz,
    requirement_evaluation jsonb,
    requirement_score_version smallint DEFAULT '1' NOT NULL,
    parse_retry_count integer DEFAULT 0 NOT NULL,
    score_retry_count integer DEFAULT 0 NOT NULL,
    hitl_required boolean,
    last_error text,
    content_changed_at timestamptz,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_c3d75a0f9afb3b60a8f097e8b1e" PRIMARY KEY (id),
    CONSTRAINT "UQ_c5444637f62729ab1c8eaa7ca61" UNIQUE (jira_key)
);

CREATE TABLE jira_webhooks (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    name varchar(255) NOT NULL,
    jira_webhook_id varchar(255),
    callback_url varchar(500) NOT NULL,
    events text NOT NULL,
    secret varchar(255) NOT NULL,
    project_key varchar(50),
    active boolean DEFAULT true NOT NULL,
    created_by uuid NOT NULL,
    last_triggered_at timestamptz,
    trigger_count integer DEFAULT 0 NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_4a4fbc9d8e77942cd51e36fdf7f" PRIMARY KEY (id)
);

CREATE TABLE module_coverage (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    workspace_id uuid,
    sprint_id varchar(100),
    module_name varchar(100) NOT NULL,
    total_tickets integer DEFAULT 0 NOT NULL,
    covered_tickets integer DEFAULT 0 NOT NULL,
    partial_tickets integer DEFAULT 0 NOT NULL,
    missing_tickets integer DEFAULT 0 NOT NULL,
    avg_coverage_score numeric(5,2) DEFAULT '0' NOT NULL,
    computed_at timestamptz DEFAULT now() NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_5d9b974c594c855f71c9f73175d" PRIMARY KEY (id)
);

CREATE TABLE notifications (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    type notifications_type_enum NOT NULL,
    title varchar(500) NOT NULL,
    message text NOT NULL,
    metadata jsonb,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    read_at timestamptz,
    CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY (id)
);

CREATE TABLE project_members (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    project_key varchar(50) NOT NULL,
    user_id uuid NOT NULL,
    added_by uuid NOT NULL,
    added_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_0b2f46f804be4aea9234c78bcc9" PRIMARY KEY (id),
    CONSTRAINT "UQ_64d1e851ea87d7f7c0383b101e2" UNIQUE (project_key, user_id)
);

CREATE TABLE project_scoring_configs (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    tenant_id uuid,
    project_id uuid NOT NULL,
    template_id uuid NOT NULL,
    rule_overrides jsonb,
    prompt_override_tags jsonb,
    custom_prompt text,
    threshold_blocker integer DEFAULT 3 NOT NULL,
    threshold_refinement integer DEFAULT 7 NOT NULL,
    rule_engine_weight numeric(3,2) DEFAULT 0.5 NOT NULL,
    llm_adjustment_weight numeric(3,2) DEFAULT 0.5 NOT NULL,
    strategy_mapping jsonb DEFAULT '{"0-3": "MAJOR_REVISION", "4-6": "QUICK_FIX", "7-9": "READY"}' NOT NULL,
    llm_model varchar(100),
    llm_max_tokens integer DEFAULT 1500 NOT NULL,
    llm_confidence_threshold integer DEFAULT 70 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "CHK_81b3ed02c5c7130afe81d731aa" CHECK (((rule_engine_weight + llm_adjustment_weight) = 1.0)),
    CONSTRAINT "PK_21a92178ba3f2636aa78b655531" PRIMARY KEY (id),
    CONSTRAINT "UQ_dc63f7c98ef156cb0bf1cafe58e" UNIQUE (project_id)
);

CREATE TABLE requirement_workflow_states (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    jira_ticket_id uuid NOT NULL,
    workflow_state jsonb NOT NULL,
    current_node requirement_workflow_states_current_node_enum DEFAULT 'extract' NOT NULL,
    previous_nodes text[] DEFAULT '{}'::text[] NOT NULL,
    status requirement_workflow_states_status_enum DEFAULT 'running' NOT NULL,
    next_action varchar(50),
    retry_count integer DEFAULT 0 NOT NULL,
    last_error text,
    langfuse_trace_id varchar(255),
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_7cde59b7ff8c0a7dacf20c03711" PRIMARY KEY (id)
);

CREATE TABLE scoring_config_versions (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    config_id uuid NOT NULL,
    config_snapshot jsonb NOT NULL,
    changed_by uuid NOT NULL,
    change_summary varchar(500),
    is_current boolean DEFAULT false NOT NULL,
    can_rollback boolean DEFAULT true NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_6b33e29db2563203a81f9f6a586" PRIMARY KEY (id)
);

CREATE TABLE scoring_templates (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    tenant_id uuid,
    name varchar(255) NOT NULL,
    langfuse_prompt_name varchar(255),
    description text,
    is_builtin boolean DEFAULT false NOT NULL,
    parent_template_id uuid,
    industry varchar(100),
    tier varchar(50) DEFAULT 'standard' NOT NULL,
    rules jsonb NOT NULL,
    llm_prompt_base text NOT NULL,
    llm_instruction_tags jsonb NOT NULL,
    created_by uuid NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_78db8960f43b510f0cbf0dd0158" PRIMARY KEY (id)
);

CREATE TABLE tenants (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    name varchar(255) NOT NULL,
    slug varchar(255) NOT NULL,
    plan tenants_plan_enum DEFAULT 'standard' NOT NULL,
    status tenants_status_enum DEFAULT 'active' NOT NULL,
    monthly_budget numeric(10,2) DEFAULT '50' NOT NULL,
    isolated_db_url text,
    owner_id uuid NOT NULL,
    metadata jsonb,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_53be67a04681c66b87ee27c9321" PRIMARY KEY (id),
    CONSTRAINT "UQ_2310ecc5cb8be427097154b18fc" UNIQUE (slug)
);

CREATE TABLE test_cases (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    test_case_id serial NOT NULL,
    ticket_id uuid NOT NULL,
    title varchar(500) NOT NULL,
    module varchar(255),
    type test_cases_type_enum NOT NULL,
    priority test_cases_priority_enum DEFAULT 'medium' NOT NULL,
    status test_cases_status_enum DEFAULT 'pending_review' NOT NULL,
    tags jsonb,
    traceability_link varchar(100),
    generated_by_model varchar(100),
    generated_by_provider varchar(50),
    tokens_input integer DEFAULT 0 NOT NULL,
    tokens_output integer DEFAULT 0 NOT NULL,
    generation_cost numeric(10,6) DEFAULT '0' NOT NULL,
    generation_job_id uuid,
    rejection_reason text,
    approved_at timestamptz,
    approved_by uuid,
    created_by uuid,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_39eb2dc90c54d7a036b015f05c4" PRIMARY KEY (id),
    CONSTRAINT "UQ_539b509aa92a680af22702a9378" UNIQUE (test_case_id)
);

CREATE TABLE test_steps (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    test_case_id uuid NOT NULL,
    step_number integer NOT NULL,
    action text NOT NULL,
    input_data text,
    expected_result text NOT NULL,
    precondition text,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_dc4b7c8833de71106032eb3a41b" PRIMARY KEY (id)
);

CREATE TABLE ticket_coverage (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    workspace_id uuid,
    ticket_id varchar(50) NOT NULL,
    ticket_title text,
    module varchar(100),
    priority varchar(20),
    test_case_count integer DEFAULT 0 NOT NULL,
    expected_test_count integer DEFAULT 0 NOT NULL,
    coverage_score numeric(5,2) DEFAULT '0' NOT NULL,
    gap_analysis jsonb,
    coverage_status varchar(20),
    last_computed_at timestamptz DEFAULT now() NOT NULL,
    sprint_id varchar(100),
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_993b6675e23334b5c80861f47ee" PRIMARY KEY (id)
);

CREATE TABLE token_usage (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    provider token_usage_provider_enum NOT NULL,
    model varchar(100) NOT NULL,
    action_type token_usage_action_type_enum NOT NULL,
    input_tokens integer NOT NULL,
    output_tokens integer NOT NULL,
    cached_input_tokens integer DEFAULT 0 NOT NULL,
    is_cached boolean DEFAULT false NOT NULL,
    cost_euro numeric(10,6) NOT NULL,
    latency_ms integer NOT NULL,
    status token_usage_status_enum NOT NULL,
    related_entity_type token_usage_related_entity_type_enum,
    related_entity_id uuid,
    created_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_b85b17103d77d9695632654729d" PRIMARY KEY (id)
);

CREATE TABLE users (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    email varchar(255) NOT NULL,
    password_hash varchar(255) NOT NULL,
    name varchar(255) NOT NULL,
    role users_role_enum DEFAULT 'qa_tester' NOT NULL,
    jira_api_token_encrypted text,
    primary_llm_api_key varchar(1000),
    fallback_llm_api_key varchar(1000),
    status users_status_enum DEFAULT 'active' NOT NULL,
    refresh_token varchar(512),
    must_change_password boolean DEFAULT false NOT NULL,
    tenant_id uuid DEFAULT '00000000-0000-0000-0000-000000000001',
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY (id),
    CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE (email)
);

CREATE INDEX "IDX_07398a50da38c568a8f6d12352" ON project_scoring_configs (template_id);
CREATE INDEX "IDX_0a18c37e4353a67e70f7924e86" ON audit_logs (action_type);
CREATE INDEX "IDX_0b00b34569b90fcd7bd4eb9f9f" ON test_cases (ticket_id);
CREATE INDEX "IDX_109638590074998bb72a2f2cf0" ON users (tenant_id);
CREATE INDEX "IDX_2a51056e0719dd6002b1588411" ON generation_jobs (ticket_id);
CREATE INDEX "IDX_2cd10fda8276bb995288acfbfb" ON audit_logs (created_at);
CREATE INDEX "IDX_33fed31d9182eace9e2f97b705" ON requirement_workflow_states (jira_ticket_id);
CREATE INDEX "IDX_550060b9bb835a0b7c3f8e51e0" ON generation_jobs (status);
CREATE INDEX "IDX_557922742d4e7b90b56e8aa840" ON evaluation_results (run_id);
CREATE INDEX "IDX_5f800d3be05e8d03d118cfd219" ON hitl_reviews (workflow_state_id);
CREATE INDEX "IDX_7331b6630bb9d4f35eb8f23ce9" ON evaluation_runs (status);
CREATE INDEX "IDX_8424bd6b7d07ccd149c75fc0bc" ON generation_jobs (user_id);
CREATE INDEX "IDX_8fb80e8097290fb2ba6959efd0" ON test_cases (status);
CREATE INDEX "IDX_9bbe9e1cd0cda137c9ab55020d" ON test_steps (test_case_id);
CREATE INDEX "IDX_9d548fd7efa0cb653cd3ea5217" ON scoring_config_versions (config_id, is_current);
CREATE INDEX "IDX_a7a9c553932522ff2e9b9fde39" ON scoring_config_versions (config_id);
CREATE INDEX "IDX_abe9cca34db20a12753265a57e" ON scoring_templates (is_builtin);
CREATE INDEX "IDX_ae474370a2bd68cf60af1eb9d0" ON project_scoring_configs (tenant_id);
CREATE INDEX "IDX_afd3360b9b79d27564e04a74e1" ON hitl_reviews (assigned_to);
CREATE INDEX "IDX_b5cd7a7188149bd75a228493e9" ON hitl_reviews (tenant_id);
CREATE INDEX "IDX_b73a696cc8c408a0ff3e71dd3f" ON requirement_workflow_states (tenant_id);
CREATE INDEX "IDX_bca5e4ccfe8ab94354d74fbab2" ON evaluation_results (test_case_id);
CREATE INDEX "IDX_bd2726fd31b35443f2245b93ba" ON audit_logs (user_id);
CREATE INDEX "IDX_c0f2f9d725c40874f90104fb8b" ON test_cases (created_at);
CREATE INDEX "IDX_d629546d1ff10e5e5b89aaaeb2" ON generation_jobs (created_at);
CREATE INDEX "IDX_db59a31a37eb5a72e665844cd2" ON scoring_templates (industry);
CREATE INDEX "IDX_dc63f7c98ef156cb0bf1cafe58" ON project_scoring_configs (project_id);
CREATE INDEX "IDX_e22e593f76057cf662b1d57b2f" ON scoring_templates (tenant_id);
CREATE INDEX "IDX_ea9ba3dfb39050f831ee3be40d" ON audit_logs (entity_type);
CREATE INDEX "IDX_efba90c155ec02ae586fb7ed31" ON tenants (owner_id);

ALTER TABLE token_usage
    ADD CONSTRAINT "FK_f3e27270e575ec838d6039f6c5a" FOREIGN KEY (user_id) REFERENCES users(id);
"""


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    missing = [table for table in TABLES if table not in existing]
    if not missing:
        return
    if len(missing) < len(TABLES):
        raise RuntimeError(
            "This database has only some of the application tables, so it was not changed. "
            f"Tables missing: {', '.join(missing)}"
        )
    op.execute(SCHEMA)


def downgrade() -> None:
    connection = op.get_bind()
    filled = [
        table
        for table in TABLES
        if connection.execute(sa.select(sa.literal(1)).select_from(sa.table(table)).limit(1)).first()
    ]
    if filled:
        raise RuntimeError(
            "Downgrading would delete data, so nothing was changed. "
            f"Tables that are not empty: {', '.join(filled)}"
        )
    op.execute(f"DROP TABLE {', '.join(TABLES)}")
    op.execute(f"DROP TYPE {', '.join(ENUMS)}")
