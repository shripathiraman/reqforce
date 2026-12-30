/**
 * Chatbot Service
 * Handles chatbot interactions and conversation management
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { ChatMessage, ChatSession, SendChatMessagePayload, SubmitFeedbackPayload } from '@/types/chatbot.types';

/**
 * No limit. The API makes two AI calls, and tries a slow provider again and then the other one, with
 * the time limits of the settings page. Giving up earlier would hide an answer that is saved and paid.
 */
const ANSWER_TIMEOUT_MS = 0;

export const chatbotService = {
  createSession: async (title?: string): Promise<ChatSession> => {
    const response = await apiClient.post<ChatSession>(endpoints.chatbot.sessions, { title });
    return response.data;
  },

  getSessions: async (): Promise<ChatSession[]> => {
    const response = await apiClient.get<ChatSession[]>(endpoints.chatbot.sessions);
    return response.data;
  },

  getMessages: async (sessionId: string): Promise<ChatMessage[]> => {
    const response = await apiClient.get<ChatMessage[]>(endpoints.chatbot.messages(sessionId));
    return response.data;
  },

  sendMessage: async ({ sessionId, content }: SendChatMessagePayload): Promise<ChatMessage> => {
    const response = await apiClient.post<ChatMessage>(
      endpoints.chatbot.messages(sessionId),
      { message: content },
      { timeout: ANSWER_TIMEOUT_MS },
    );
    return response.data;
  },

  submitFeedback: async ({ messageId, rating, comment }: SubmitFeedbackPayload): Promise<ChatMessage> => {
    const response = await apiClient.patch<ChatMessage>(endpoints.chatbot.feedback(messageId), {
      rating,
      comment,
    });
    return response.data;
  },

  deleteSession: async (sessionId: string): Promise<void> => {
    await apiClient.delete(endpoints.chatbot.sessionDetail(sessionId));
  },
};
