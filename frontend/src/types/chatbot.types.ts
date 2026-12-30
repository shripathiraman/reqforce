/**
 * Chatbot and conversation related types
 */

export type ChatMessageRole = 'user' | 'assistant' | 'system' | 'tool';
export type IntentType = 'query' | 'action' | 'jira' | 'general';

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
  
  // What the answer is based on: result n belongs to call n
  toolCalls?: ChatToolCall[] | null;
  toolResults?: { found?: boolean }[] | null;

  // Feedback fields
  feedbackRating?: 'positive' | 'negative' | null;
  feedbackComment?: string | null;
}

export interface SubmitFeedbackPayload {
  messageId: string;
  rating: 'positive' | 'negative';
  comment?: string;
}

export interface ChatToolCall {
  toolName: string;
  parameters: { key?: string };
}

export interface IntentClassification {
  intent: IntentType;
  confidence: number;
  parameters?: Record<string, unknown>;
}

export interface ChatResponse {
  message: ChatMessage;
  sessionId?: string;
  suggestedActions?: ChatSuggestedAction[];
}

export interface ChatSuggestedAction {
  label: string;
  intent: IntentType;
  parameters?: Record<string, unknown>;
}

export interface ChatHistory {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatbotConfig {
  model: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
}

export interface SendChatMessagePayload {
  sessionId: string;
  content: string;
}
