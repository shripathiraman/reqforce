/**
 * Auth Query Hooks
 * TanStack Query hooks for authentication-related queries
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { authService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';

type User = unknown;

/**
 * Hook to fetch current authenticated user
 */
export const useGetCurrentUser = (): UseQueryResult<User> => {
  return useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: () => authService.getProfile(),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

/**
 * Hook to fetch user profile
 */
export const useGetProfile = (enabled: boolean = true): UseQueryResult<User> => {
  return useQuery({
    queryKey: queryKeys.auth.profile,
    queryFn: () => authService.getProfile(),
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};
