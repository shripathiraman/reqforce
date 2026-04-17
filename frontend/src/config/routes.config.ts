/**
 * Route path constants
 */

export const ROUTES = {
  // Public routes
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',

  // Protected routes - Dashboard
  DASHBOARD: '/dashboard',

  // Protected routes - Jira Tickets
  JIRA_TICKETS: '/jira-tickets',

  // Protected routes - Generation Queue
  GENERATION_QUEUE: '/generation-queue',

  // Protected routes - Test Cases
  TEST_CASES: '/test-cases',
  TEST_CASE_DETAIL: (id: string) => `/test-cases/${id}`,

  // Protected routes - Exports
  EXPORTS: '/exports',

  // Protected routes - Notifications
  NOTIFICATIONS: '/notifications',

  // Protected routes - Chatbot
  CHATBOT: '/chatbot',

  // Protected routes - Admin
  ADMIN: '/admin',
  ADMIN_USERS: '/admin/users',
  ADMIN_JIRA_SETTINGS: '/admin/jira-settings',
  ADMIN_LLM_SETTINGS: '/admin/llm-settings',
  ADMIN_BUDGET: '/admin/budget',

  // Fallback
  NOT_FOUND: '/*',
};
