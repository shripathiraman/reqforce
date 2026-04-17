/**
 * Service Layer Index
 * Aggregates all API service exports for convenient importing
 */

export { apiClient } from './api.client';
export { authService } from './auth.service';
export { chatbotService } from './chatbot.service';
export { dashboardService } from './dashboard.service';
export { jiraService } from './jira.service';

// Re-export commonly used types for convenience
export type { ChatResponse, ChatHistory } from '@/types/chatbot.types';
