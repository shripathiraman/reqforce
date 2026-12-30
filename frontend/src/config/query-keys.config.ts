/**
 * TanStack Query key factory
 * Centralized query key definitions for cache invalidation and refetching
 */

import type { TicketFilters } from '@/types/jira.types';
import type { TestCaseFilters } from '@/types/test-case.types';
import type { GenerationQueueFilters } from '@/types/generation.types';
import type { NotificationFilters } from '@/types/notification.types';
import type { AuditFilters } from '@/types/audit.types';

export const queryKeys = {
  // Auth
  auth: {
    all: ['auth'] as const,
    me: ['auth', 'me'] as const,
    profile: ['auth', 'profile'] as const,
    user: (id: string) => ['auth', 'user', id] as const,
  },

  // Dashboard
  dashboard: {
    all: ['dashboard'] as const,
    list: (filters?: unknown) => [...queryKeys.dashboard.all, 'list', filters] as const,
    summary: ['dashboard', 'summary'] as const,
    widgets: ['dashboard', 'widgets'] as const,
    stats: () => [...queryKeys.dashboard.all, 'stats'] as const,
    activity: () => [...queryKeys.dashboard.all, 'activity'] as const,
    tokenUsage: () => [...queryKeys.dashboard.all, 'tokenUsage'] as const,
    tokenUsageTrend: () => [...queryKeys.dashboard.all, 'tokenUsageTrend'] as const,
    queueHealth: () => [...queryKeys.dashboard.all, 'queueHealth'] as const,
    recentTestCases: () => [...queryKeys.dashboard.all, 'recentTestCases'] as const,
    exportStatus: () => [...queryKeys.dashboard.all, 'exportStatus'] as const,
  },

  // Coverage
  coverage: {
    all: ['coverage'] as const,
  },

  // Metrics
  metrics: {
    all: ['metrics'] as const,
    overview: (filter?: unknown) => [...queryKeys.metrics.all, 'overview', filter] as const,
    chart: (chartType: string) => [...queryKeys.metrics.all, 'chart', chartType] as const,
    tokens: (filter?: unknown) => [...queryKeys.metrics.all, 'tokens', filter] as const,
    budget: (filter?: unknown) => [...queryKeys.metrics.all, 'budget', filter] as const,
  },

  // Settings
  settings: {
    all: ['settings'] as const,
    budgetConfig: () => [...queryKeys.settings.all, 'budget-config'] as const,
    budgetUsage: () => [...queryKeys.settings.all, 'budget-usage'] as const,
    llmConfig: () => [...queryKeys.settings.all, 'llm-config'] as const,
    providerStatuses: () => [...queryKeys.settings.all, 'provider-statuses'] as const,
    jiraConfig: () => [...queryKeys.settings.all, 'jira-config'] as const,
  },

  // Budget
  budget: {
    all: ['budget'] as const,
    config: () => [...queryKeys.budget.all, 'config'] as const,
    usage: () => [...queryKeys.budget.all, 'usage'] as const,
  },

  // Chatbot
  chatbot: {
    all: ['chatbot'] as const,
    history: (conversationId?: string) =>
      conversationId ? [...queryKeys.chatbot.all, 'history', conversationId] : [...queryKeys.chatbot.all, 'history'],
    conversation: (conversationId: string) => [...queryKeys.chatbot.all, 'conversation', conversationId] as const,
  },

  // Jira Tickets
  jiraTickets: {
    all: ['jiraTickets'] as const,
    list: (filters?: TicketFilters) => [
      ...queryKeys.jiraTickets.all,
      'list',
      {
        page: filters?.page ?? 1,
        pageSize: filters?.pageSize,
        status: filters?.status,
        search: filters?.search,
        projectKey: filters?.projectKey,
        issueType: filters?.issueType,
        reqScoreLabel: filters?.reqScoreLabel,
        priority: filters?.priority,
        startDate: filters?.startDate,
        endDate: filters?.endDate,
      },
    ] as const,
    stats: () => [...queryKeys.jiraTickets.all, 'stats'] as const,
    detail: (id: string) => [...queryKeys.jiraTickets.all, 'detail', id] as const,
    projects: () => [...queryKeys.jiraTickets.all, 'projects'] as const,
    projectDetail: (id: string) => [...queryKeys.jiraTickets.all, 'project', id] as const,
    webhooks: () => [...queryKeys.jiraTickets.all, 'webhooks'] as const,
    polling: () => [...queryKeys.jiraTickets.all, 'polling'] as const,
    projectConfig: (key: string) => [...queryKeys.jiraTickets.all, 'config', key] as const,
    projectMeta: (key: string) => [...queryKeys.jiraTickets.all, 'meta', key] as const,
    projectMembers: (key: string) => [...queryKeys.jiraTickets.all, 'members', key] as const,
    projectPromptPreview: (key: string) => [...queryKeys.jiraTickets.all, 'prompt-preview', key] as const,
  },

  // Test Cases
  testCases: {
    all: ['testCases'] as const,
    list: (filters?: TestCaseFilters) => [...queryKeys.testCases.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.testCases.all, 'detail', id] as const,
  },

  // Generation Queue
  generationQueue: {
    all: ['generationQueue'] as const,
    list: (filters?: GenerationQueueFilters) => [...queryKeys.generationQueue.all, 'list', filters] as const,
    job: (jobId: string) => [...queryKeys.generationQueue.all, 'job', jobId] as const,
    jobs: () => [...queryKeys.generationQueue.all, 'jobs'] as const,
    stats: () => [...queryKeys.generationQueue.all, 'stats'] as const,
  },

  // Evaluation
  evaluation: {
    all: ['evaluation'] as const,
    latest: (testCaseId: string) => [...queryKeys.evaluation.all, 'latest', testCaseId] as const,
    run: (runId: string) => [...queryKeys.evaluation.all, 'run', runId] as const,
  },

  // Notifications
  notifications: {
    all: ['notifications'] as const,
    list: (filters?: NotificationFilters) => [...queryKeys.notifications.all, 'list', filters] as const,
    unreadCount: () => [...queryKeys.notifications.all, 'unreadCount'] as const,
  },

  // Users
  users: {
    all: ['users'] as const,
    list: () => [...queryKeys.users.all, 'list'] as const,
    everyone: () => [...queryKeys.users.all, 'everyone'] as const,
    detail: (id: string) => [...queryKeys.users.all, 'detail', id] as const,
  },

  // Exports
  exports: {
    all: ['exports'] as const,
    history: () => [...queryKeys.exports.all, 'history'] as const,
    job: (jobId: string) => [...queryKeys.exports.all, 'job', jobId] as const,
    preview: (filters?: Record<string, unknown>) => [...queryKeys.exports.all, 'preview', filters] as const,
    modules: () => [...queryKeys.exports.all, 'modules'] as const,
  },

  // Audit Logs
  audit: {
    all: ['audit'] as const,
    logs: (filters?: AuditFilters) => [...queryKeys.audit.all, 'logs', filters] as const,
    stats: (entityType?: string) => [...queryKeys.audit.all, 'stats', entityType ?? 'all'] as const,
    detail: (id: string) => [...queryKeys.audit.all, 'detail', id] as const,
  },

  // Token Usage
  tokenUsage: {
    all: ['tokenUsage'] as const,
    list: (filters?: unknown) => [...queryKeys.tokenUsage.all, 'list', filters] as const,
    summary: (filters?: unknown) => [...queryKeys.tokenUsage.all, 'summary', filters] as const,
    detail: (id: string) => [...queryKeys.tokenUsage.all, 'detail', id] as const,
  },

  // HITL
  hitl: {
    all: ['hitl'] as const,
    myTasks: () => [...queryKeys.hitl.all, 'myTasks'] as const,
    allTasks: (status?: string) => [...queryKeys.hitl.all, 'allTasks', status] as const,
    detail: (id: string) => [...queryKeys.hitl.all, 'detail', id] as const,
    stats: () => [...queryKeys.hitl.all, 'stats'] as const,
  },

  // Workflow
  workflow: {
    all: ['workflow'] as const,
    list: () => [...queryKeys.workflow.all, 'list'] as const,
    detail: (id: string) => [...queryKeys.workflow.all, 'detail', id] as const,
  },

  // Scoring Templates
  templates: {
    all: ['templates'] as const,
    list: () => [...queryKeys.templates.all, 'list'] as const,
    builtin: () => [...queryKeys.templates.all, 'builtin'] as const,
    filtered: (params: { industry?: string; tier?: string }) => [...queryKeys.templates.all, 'filtered', params] as const,
    detail: (id: string) => [...queryKeys.templates.all, 'detail', id] as const,
  },

  // Project Scoring Config
  scoringConfig: {
    all: ['scoringConfig'] as const,
    detail: (projectId: string) => [...queryKeys.scoringConfig.all, 'detail', projectId] as const,
    history: (projectId: string) => [...queryKeys.scoringConfig.all, 'history', projectId] as const,
    version: (projectId: string, versionId: string) =>
      [...queryKeys.scoringConfig.all, 'version', projectId, versionId] as const,
  },
};
