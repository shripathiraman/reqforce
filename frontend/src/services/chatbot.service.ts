/**
 * Chatbot Service
 * Handles chatbot interactions and conversation management
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { ChatMessage, ChatSession, SendChatMessagePayload } from '@/types/chatbot.types';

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
    const response = await apiClient.post<ChatMessage>(endpoints.chatbot.messages(sessionId), {
      message: content,
    });
    return response.data;
  },

  deleteSession: async (sessionId: string): Promise<void> => {
    await apiClient.delete(endpoints.chatbot.sessionDetail(sessionId));
  },
};
