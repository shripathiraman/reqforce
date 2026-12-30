/**
 * API configuration and endpoints
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

export const apiConfig = {
  baseURL: API_BASE_URL,
  socketURL: SOCKET_URL,
  timeout: 30000,
  retryAttempts: 2,
  retryDelay: 1000,
};

/**
 * API Endpoints map
 */
export const endpoints = {
  // Auth
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    logout: '/auth/logout',
    refresh: '/auth/refresh',
    profile: '/auth/me',
    forgotPassword: '/auth/forgot-password',
    changePassword: '/auth/change-password',
  },

  // Users
  users: {
    list: '/users',
    detail: (id: string) => `/users/${id}`,
    create: '/users',
    update: (id: string) => `/users/${id}`,
    delete: (id: string) => `/users/${id}`,
    export: '/users/export',
    jiraToken: (id: string) => `/users/${id}/jira-token`,
    resetPassword: (id: string) => `/users/${id}/reset-password`,
  },

  // Jira Tickets
  jira: {
    tickets: '/jira/tickets',
    stats: '/jira/tickets/stats',
    ticketDetail: (id: string) => `/jira/tickets/${id}`,
    ticketUpdate: (id: string) => `/jira/tickets/${id}`,
    projects: '/jira/projects',
    projectDetail: (id: string) => `/jira/projects/${id}`,
    projectMeta: (key: string) => `/jira/projects/${key}/meta`,
    projectConfig: (key: string) => `/jira/projects/${key}/config`,
    projectSync: (key: string) => `/jira/projects/${key}/sync`,
    projectMembers: (key: string) => `/jira/projects/${key}/members`,
    projectMember: (key: string, userId: string) => `/jira/projects/${key}/members/${userId}`,
    projectPromptPreview: (key: string) => `/jira/projects/${key}/prompt-preview`,
    sync: '/jira/projects/sync',
    polling: '/jira/polling',
    process: '/jira/projects/process',
    resync: '/jira/projects/resync',
    webhook: '/jira/webhook',
    webhooks: '/jira/webhooks',
    webhookDetail: (id: string) => `/jira/webhooks/${id}`,
    validateToken: '/jira/validate-token',
    ticketReview: (id: string) => `/jira/tickets/${id}/review`,
    ticketCancel: (id: string) => `/jira/tickets/${id}/cancel`,
    ticketReprocess: (id: string) => `/jira/tickets/${id}/reprocess`,
    ticketRequeue: (id: string) => `/jira/tickets/${id}/requeue`,
  },

  // Test Cases
  testCases: {
    list: '/test-cases',
    detail: (id: string) => `/test-cases/${id}`,
    create: '/test-cases',
    update: (id: string) => `/test-cases/${id}`,
    delete: (id: string) => `/test-cases/${id}`,
    approve: (id: string) => `/test-cases/${id}/approve`,
    reject: (id: string) => `/test-cases/${id}/reject`,
    regenerate: (id: string) => `/test-cases/${id}/regenerate`,
    bulkAction: '/test-cases/bulk-action',
  },

  // Generation Queue
  generation: {
    queue: '/generation/queue',
    batch: '/generation/batch',
    stats: '/generation/queue/stats',
    jobDetail: (jobId: string) => `/generation/queue/${jobId}`,
    trigger: '/generation/queue',
    triggerBulk: '/generation/queue',
    cancel: (jobId: string) => `/generation/queue/${jobId}/cancel`,
    retry: (jobId: string) => `/generation/queue/${jobId}/retry`,
  },

  evaluation: {
    trigger: '/evaluation/trigger',
    run: (runId: string) => `/evaluation/runs/${runId}`,
    latest: (testCaseId: string) => `/evaluation/results/${testCaseId}/latest`,
  },

  // Exports
  exports: {
    list: '/export',
    trigger: '/export',
    download: (jobId: string) => `/export/${jobId}/download`,
    delete: (jobId: string) => `/export/${jobId}`,
    history: '/export',
    jobDetail: (jobId: string) => `/export/${jobId}`,
    preview: '/export/preview',
    modules: '/export/modules',
  },

  // Notifications
  notifications: {
    list: '/notifications',
    markAsRead: (id: string) => `/notifications/${id}/read`,
    markAllAsRead: '/notifications/mark-all-read',
    unreadCount: '/notifications/unread-count',
  },

  // Dashboard
  dashboard: {
    stats: '/dashboard',
    summary: '/dashboard/summary',
    activity: '/dashboard/activity',
    queueHealth: '/dashboard/queue-health',
    recentTestCases: '/dashboard/recent-test-cases',
    exportStatus: '/dashboard/export-status',
    tokenUsageTrend: '/dashboard/token-usage-trend',
    tokenUsage: '/dashboard/token-usage',
  },

  // Coverage
  coverage: {
    summary: '/coverage/summary',
    tickets: '/coverage/tickets',
  },

  // Chatbot
  chatbot: {
    sessions: '/chatbot/sessions',
    sessionDetail: (id: string) => `/chatbot/sessions/${id}`,
    messages: (id: string) => `/chatbot/sessions/${id}/messages`,
    feedback: (messageId: string) => `/chatbot/messages/${messageId}/feedback`,
  },

  // Settings & Configuration
  settings: {
    budget: '/settings/budget',
    budgetUsage: '/settings/budget/usage',
    llmConfig: '/settings/llm',
    llmTestConnection: '/settings/llm/test-connection',
    llmTestWorkflow: '/settings/llm/test-workflow',
    llmProviderStatuses: '/settings/llm/provider-statuses',
    llmReset: '/settings/llm/reset',
    featureFlags: '/settings/feature-flags',
    featureFlagsReset: '/settings/feature-flags/reset',
    jiraWorkspace: '/settings/jira',
    jiraWorkspaceTest: '/settings/jira/test-connection',
  },

  // Requirement Scoring
  requirementScoring: {
    score: (ticketId: string) => `/requirement-scoring/${ticketId}/score`,
    simulate: (ticketId: string) => `/requirement-scoring/${ticketId}/simulate`,
    batch: '/requirement-scoring/batch',
    evaluation: (ticketId: string) => `/requirement-scoring/${ticketId}`,
  },

  // Audit Logs
  audit: {
    logs: '/audit/logs',
    stats: '/audit/logs/stats',
    detail: (id: string) => `/audit/logs/${id}`,
  },

  // HITL Workflows
  hitl: {
    myTasks: '/hitl/tasks',
    allTasks: '/hitl/tasks/all',
    taskDetail: (id: string) => `/hitl/tasks/${id}`,
    stats: '/hitl/stats',
  },

  // Requirement Workflow
  workflow: {
    start: '/requirements/workflow/start',
    list: '/requirements/workflow',
    detail: (id: string) => `/requirements/workflow/${id}`,
    decide: (hitlReviewId: string) => `/requirements/hitl/${hitlReviewId}/decide`,
  },

  // Token Usage
  tokenUsage: {
    list: '/token-usage',
    summary: '/token-usage/summary',
    export: '/token-usage/export',
  },

  // Scoring Templates
  templates: {
    list: '/templates',
    builtin: '/templates/builtin',
    premium: '/templates/premium',
    byIndustry: (industry: string) => `/templates/industry/${industry}`,
    detail: (id: string) => `/templates/${id}`,
    create: '/templates',
    update: (id: string) => `/templates/${id}`,
    delete: (id: string) => `/templates/${id}`,
    getPrompt: (id: string) => `/templates/${id}/prompt`,
    syncPrompt: (id: string) => `/templates/${id}/prompt/sync`,
  },

  // Project Scoring Config
  scoringConfig: {
    detail: (projectId: string) => `/projects/${projectId}/scoring-config`,
    create: (projectId: string) => `/projects/${projectId}/scoring-config`,
    update: (projectId: string) => `/projects/${projectId}/scoring-config`,
    history: (projectId: string) => `/projects/${projectId}/scoring-config/history`,
    version: (projectId: string, versionId: string) =>
      `/projects/${projectId}/scoring-config/versions/${versionId}`,
    rollback: (projectId: string) => `/projects/${projectId}/scoring-config/rollback`,
    test: (projectId: string) => `/projects/${projectId}/scoring-config/test`,
  },
};

/**
 * Get full API URL from endpoint path
 */
export const getApiUrl = (endpoint: string): string => {
  return `${API_BASE_URL}${endpoint}`;
};
