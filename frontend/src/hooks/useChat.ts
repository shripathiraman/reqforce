/**
 * Chatbot Query Hooks
 * TanStack Query hooks for chat-related queries
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { chatbotService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type { ChatMessage, ChatSession } from '@/types/chatbot.types';

/**
 * Hook to fetch chat sessions
 */
export const useChatSessions = (): UseQueryResult<ChatSession[]> => {
  return useQuery({
    queryKey: queryKeys.chatbot.all,
    queryFn: () => chatbotService.getSessions(),
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useChatMessages = (
  sessionId?: string,
  enabled: boolean = true
): UseQueryResult<ChatMessage[]> => {
  return useQuery({
    queryKey: queryKeys.chatbot.history(sessionId),
    queryFn: () => chatbotService.getMessages(sessionId as string),
    enabled: enabled && !!sessionId,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};
