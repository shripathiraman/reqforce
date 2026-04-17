/**
 * Hooks Index
 * Aggregates all custom hooks for convenient importing
 */

// Query Hooks
export { useGetCurrentUser, useGetProfile } from './useAuth';
export { useChatSessions, useChatMessages } from './useChat';
export {
  useDashboard,
  useDashboardSummary,
  useDashboardTokenUsage,
  useDashboardActivity,
  useDashboardQueueHealth,
  useDashboardRecentTestCases,
  useDashboardExportStatus,
} from './useDashboard';
export {
  useMetrics,
  useChartData,
  useTokenMetrics,
  useBudgetMetrics,
} from './useMetrics';
export {
  useJiraTickets,
  useJiraTicket,
  useJiraProjects,
  useJiraProject,
} from './useJira';
export {
  useBudgetConfig,
  useBudgetUsage,
  useLlmConfig,
} from './useSettings';
export {
  useBudgetSettings,
  useSaveBudget,
} from './useBudget';
export {
  useTestCases,
  useTestCase,
  useTestCaseHistory,
} from './useTestCases';

// Mutation Hooks
export {
  useLogin,
  useSignup,
  useLogout,
} from './useAuthMutations';
export {
  useCreateChatSession,
  useSendMessage,
  useDeleteChatSession,
} from './useChatMutations';
export {
  useSyncJiraTickets,
} from './useJiraMutations';
export {
  useUpdateBudgetConfig,
  useUpdateLlmConfig,
  useTestLlmConnection,
  useResetLlmConfig,
  useUpdateJiraConfig,
} from './useSettingsMutations';
export {
  useExportData,
  useExportTestCases,
  useExportMetricsReport,
  useExportAuditLog,
  useRunTestCase,
} from './useDataOperationsMutations';

// Utility Hooks
export { useDebounce } from './useDebounce';
export { useLocalStorage } from './useLocalStorage';
export { usePageTitle } from './usePageTitle';
export { useNotifications } from './useNotifications';
