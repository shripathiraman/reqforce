/**
 * Auth Mutation Hooks
 * TanStack Query mutations for authentication operations
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { authService } from '@/services';
import type { AuthResponse, LoginCredentials, RegisterCredentials } from '@/types/user.types';

/**
 * Hook for login mutation
 */
export const useLogin = (): UseMutationResult<AuthResponse, Error, LoginCredentials> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (credentials: LoginCredentials) => authService.login(credentials),
    onSuccess: (data) => {
      // Invalidate user query and update cache
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      queryClient.setQueryData(['auth', 'me'], data.user || data);
      // Store token in local storage
      if (typeof window !== 'undefined') {
        localStorage.setItem('access_token', data.accessToken);
        if (data.refreshToken) {
          localStorage.setItem('refresh_token', data.refreshToken);
        }
      }
    },
    onError: (error) => {
      console.error('Login failed:', error);
    },
  });
};

/**
 * Hook for signup mutation
 */
export const useSignup = (): UseMutationResult<unknown, Error, RegisterCredentials> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userData: RegisterCredentials) => authService.register(userData),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      queryClient.setQueryData(['auth', 'me'], data.user || data);
      if (typeof window !== 'undefined') {
        localStorage.setItem('access_token', data.accessToken);
        if (data.refreshToken) {
          localStorage.setItem('refresh_token', data.refreshToken);
        }
      }
    },
  });
};

/**
 * Hook for logout mutation
 */
export const useLogout = (): UseMutationResult<void, Error> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authService.logout(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth'] });
      if (typeof window !== 'undefined') {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      }
    },
  });
};
