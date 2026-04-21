/**
 * Socket.IO Provider for real-time updates
 */

import { createContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { apiConfig } from '@/config/api.config';
import { queryKeys } from '@/config/query-keys.config';
import type { GenerationProgress, GenerationCompleteEvent } from '@/types/generation.types';
import type { Notification } from '@/types/notification.types';

export interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  isConnecting: boolean;
  on: (event: string, callback: (...args: unknown[]) => void) => void;
  emit: (event: string, data?: unknown) => void;
  off: (event: string, callback?: (...args: unknown[]) => void) => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const SocketContext = createContext<SocketContextType | undefined>(undefined);

interface SocketProviderProps {
  children: ReactNode;
}

export function SocketProvider({ children }: SocketProviderProps) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    // Get token from localStorage
    const storedToken = localStorage.getItem('access_token');
    
    // Only connect if user is authenticated and has a token
    if (!isAuthenticated || !storedToken) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    setIsConnecting(true);

    // Create socket connection
    const newSocket = io(apiConfig.socketURL, {
      auth: {
        token: storedToken,
      },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    });

    // Connection events
    newSocket.on('connect', () => {
      console.log('Socket connected:', newSocket.id);
      setIsConnected(true);
      setIsConnecting(false);
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
      setIsConnecting(false);
    });

    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      setIsConnecting(false);
    });

    // Generation progress events
    newSocket.on('generation:progress', (data: GenerationProgress) => {
      queryClient.setQueryData(queryKeys.generationQueue.job(data.jobId), data);
    });

    newSocket.on('generation:complete', (data: GenerationCompleteEvent) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats() });
      queryClient.invalidateQueries({ queryKey: queryKeys.budget.usage() });
      toast.success(`${data.testCaseCount} test cases generated for ${data.ticketKey}`);
    });

    newSocket.on('generation:failed', (data: { jobId: string; ticketKey?: string; error: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
      toast.error(`Generation failed${data.ticketKey ? ` for ${data.ticketKey}` : ''}: ${data.error}`);
    });

    newSocket.on('evaluation:queued', (data: { runId: string; testCaseCount: number }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.all });
      toast.info(`Evaluation queued for ${data.testCaseCount} test case${data.testCaseCount === 1 ? '' : 's'}`);
    });

    newSocket.on('evaluation:progress', (data: { runId: string; completed: number; total: number }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.run(data.runId) });
      if (data.completed === data.total) {
        queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.all });
      }
    });

    newSocket.on('evaluation:completed', (data: { runId: string; averageScore: number; passedCount: number; failedCount: number }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
      toast.success(`Evaluation completed: ${Math.round(data.averageScore * 100)}% average score`);
    });

    newSocket.on('evaluation:failed', (data: { runId: string; error: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.all });
      toast.error(`Evaluation failed: ${data.error}`);
    });

    // Notification events
    newSocket.on('notification:new', (data: Notification) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      if (data.severity === 'critical' || data.type === 'budget_alert') {
        toast.warning(data.message);
      } else {
        toast.info(data.title);
      }
    });

    // Ticket events
    newSocket.on('ticket:new', (data: { count: number; project: string }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats() });
      toast.info(`${data.count} new ticket${data.count > 1 ? 's' : ''} detected in ${data.project}`);
    });

    setSocket(newSocket);

    // Cleanup
    return () => {
      newSocket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const contextValue: SocketContextType = {
    socket,
    isConnected,
    isConnecting,
    on: (event: string, callback: (...args: unknown[]) => void) => {
      socket?.on(event, callback);
    },
    emit: (event: string, data?: unknown) => {
      socket?.emit(event, data);
    },
    off: (event: string, callback?: (...args: unknown[]) => void) => {
      socket?.off(event, callback);
    },
  };

  return (
    <SocketContext.Provider value={contextValue}>
      {children}
    </SocketContext.Provider>
  );
}
