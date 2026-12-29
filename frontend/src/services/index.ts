/**
 * Service Layer Index
 * Aggregates all API service exports for convenient importing
 */

export { apiClient } from './api.client';
export { authService } from './auth.service';
export { chatbotService } from './chatbot.service';
export { coverageService } from './coverage.service';
export { dashboardService } from './dashboard.service';
export { jiraService } from './jira.service';
export { profileService } from './profile.service';
export { requirementScoringService } from './requirement-scoring.service';
export { templatesService, scoringConfigService } from './scoring-config.service';

// Re-export commonly used types for convenience
export type { ChatResponse, ChatHistory } from '@/types/chatbot.types';
