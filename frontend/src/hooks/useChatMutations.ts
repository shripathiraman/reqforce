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
    // Show the question at once. The saved conversation replaces it.
    onMutate: async ({ sessionId, content }) => {
      const queryKey = queryKeys.chatbot.history(sessionId);
      await queryClient.cancelQueries({ queryKey });
      const question: ChatMessage = {
        id: 'sending',
        sessionId,
        role: 'user',
        content,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(queryKey, (old: ChatMessage[] = []) => [...old, question]);
    },
    // Also after an error, because the question can be saved without an answer.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.chatbot.all }),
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
