/**
 * Chat Mutation Hooks
 * TanStack Query mutations for chat operations
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { chatbotService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type { ChatMessage, ChatSession, SendChatMessagePayload, SubmitFeedbackPayload } from '@/types/chatbot.types';

/**
 * Hook for creating a chat session
 */
export const useCreateChatSession = (): UseMutationResult<ChatSession, Error, string | undefined> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (title?: string) => chatbotService.createSession(title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chatbot.all });
    },
  });
};

/**
 * Hook for sending chat message
 */
export const useSendMessage = (): UseMutationResult<ChatMessage, Error, SendChatMessagePayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SendChatMessagePayload) => chatbotService.sendMessage(payload),
    onSuccess: (_, payload) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chatbot.history(payload.sessionId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.chatbot.all });
    },
  });
};

export const useDeleteChatSession = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: string) => chatbotService.deleteSession(sessionId),
    onSuccess: (_, sessionId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chatbot.all });
      queryClient.removeQueries({ queryKey: queryKeys.chatbot.history(sessionId) });
    },
  });
};

/**
 * Hook for submitting message feedback
 */
export const useSubmitFeedback = (): UseMutationResult<ChatMessage, Error, SubmitFeedbackPayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SubmitFeedbackPayload) => chatbotService.submitFeedback(payload),
    onSuccess: (updatedMessage) => {
      // Update the specific message in the cache
      queryClient.setQueryData(
        queryKeys.chatbot.history(updatedMessage.sessionId),
        (oldMessages: ChatMessage[] | undefined) => {
          if (!oldMessages) return oldMessages;
          return oldMessages.map((msg) =>
            msg.id === updatedMessage.id ? updatedMessage : msg,
          );
        },
      );
    },
  });
};
