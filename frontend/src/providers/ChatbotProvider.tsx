/**
 * Chatbot Context - Manages floating chatbot widget state
 */

import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useCreateChatSession } from '@/hooks/useChatMutations';
import type { ReactNode } from 'react';

interface ChatbotContextType {
  isOpen: boolean;
  sessionId: string | null;
  isLoading: boolean;
  open: () => Promise<void>;
  close: () => void;
  toggle: () => Promise<void>;
}

const ChatbotContext = createContext<ChatbotContextType | undefined>(undefined);

export function ChatbotProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const createSession = useCreateChatSession();

  // Initialize session from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('floating-chatbot-session');
      if (saved) {
        setSessionId(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  // Save session to localStorage
  useEffect(() => {
    if (sessionId) {
      localStorage.setItem('floating-chatbot-session', sessionId);
    }
  }, [sessionId]);

  const open = useCallback(async () => {
    setIsOpen(true);

    // Create a new session if needed
    if (!sessionId) {
      setIsLoading(true);
      try {
        const newSession = await createSession.mutateAsync('Chat Session');
        setSessionId(newSession.id);
      } catch (error) {
        console.error('Failed to create chat session:', error);
        setIsLoading(false);
      } finally {
        setIsLoading(false);
      }
    }
  }, [sessionId, createSession]);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggle = useCallback(async () => {
    if (isOpen) {
      close();
    } else {
      await open();
    }
  }, [isOpen, open, close]);

  return (
    <ChatbotContext.Provider
      value={{
        isOpen,
        sessionId,
        isLoading,
        open,
        close,
        toggle,
      }}
    >
      {children}
    </ChatbotContext.Provider>
  );
}

export function useChatbot() {
  const context = useContext(ChatbotContext);
  if (!context) {
    throw new Error('useChatbot must be used within a ChatbotProvider');
  }
  return context;
}
