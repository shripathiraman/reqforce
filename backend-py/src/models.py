"""Central registry importing all 27 SQLAlchemy 2.0 models for Alembic metadata discovery."""

from src.assistant.chatbot.models import ChatMessage, ChatSession
from src.audit.models import AuditLog
from src.identity.sessions.models import UserSession
from src.identity.tenants.models import Tenant
from src.identity.users.models import User
from src.pipeline.evaluation.models import EvaluationResult, EvaluationRun
from src.pipeline.generator.models import GenerationJob
from src.pipeline.jira.models import JiraProject, JiraTicket, JiraWebhook, ProjectMember
from src.pipeline.requirement_scoring.models import RequirementScore
from src.pipeline.requirement_workflow.models import RequirementWorkflowState
from src.platform.notifications.models import Notification
from src.platform.project_config.models import ProjectScoringConfig, ScoringConfigVersion
from src.platform.settings.models import AppConfig
from src.platform.token_usage.models import TokenUsage
from src.workspace.coverage.models import ModuleCoverage, TicketCoverage
from src.workspace.export.models import ExportJob
from src.workspace.hitl.models import HitlReview
from src.workspace.templates.models import ScoringTemplate
from src.workspace.test_cases.models import TestCase, TestStep

__all__ = [
    "AppConfig",
    "AuditLog",
    "ChatMessage",
    "ChatSession",
    "EvaluationResult",
    "EvaluationRun",
    "ExportJob",
    "GenerationJob",
    "HitlReview",
    "JiraProject",
    "JiraTicket",
    "JiraWebhook",
    "ModuleCoverage",
    "Notification",
    "ProjectMember",
    "ProjectScoringConfig",
    "RequirementScore",
    "RequirementWorkflowState",
    "ScoringConfigVersion",
    "ScoringTemplate",
    "Tenant",
    "TestCase",
    "TestStep",
    "TicketCoverage",
    "TokenUsage",
    "User",
    "UserSession",
]
