/**
 * TanStack Query (React Query) client configuration
 */

import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes (garbage collection time)
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * Math.pow(2, attempt), 10000),
    },
    mutations: {
      // The API may have done the work, or paid for an AI call, before it failed
      retry: false,
    },
  },
});
