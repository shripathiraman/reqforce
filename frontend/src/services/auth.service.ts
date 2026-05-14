/**
 * Authentication Service
 * Handles login, register, token refresh, and logout
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { LoginCredentials, RegisterCredentials, ForgotPasswordCredentials, AuthResponse, User } from '@/types/user.types';

export const authService = {
  /**
   * Login with email and password
   */
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>(endpoints.auth.login, credentials);
    return response.data;
  },

  /**
   * Register a new user
   */
  register: async (credentials: RegisterCredentials): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>(endpoints.auth.register, credentials);
    return response.data;
  },

  /**
   * Refresh access token using refresh token
   */
  refreshToken: async (): Promise<AuthResponse> => {
    const refreshToken = localStorage.getItem('refresh_token');
    const response = await apiClient.post<AuthResponse>(endpoints.auth.refresh, {
      refreshToken,
    });
    return response.data;
  },

  /**
   * Request password reset
   */
  forgotPassword: async (credentials: ForgotPasswordCredentials): Promise<{ message: string }> => {
    const response = await apiClient.post<{ message: string }>(endpoints.auth.forgotPassword, credentials);
    return response.data;
  },

  /**
   * Change password — used in forced reset flow after login
   */
  changePassword: async (payload: { changePasswordToken: string; currentPassword: string; newPassword: string }): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>(endpoints.auth.changePassword, payload);
    return response.data;
  },

  /**
   * Logout (clear tokens on backend, optional)
   */
  logout: async (): Promise<void> => {
    await apiClient.post(endpoints.auth.logout);
  },

  /**
   * Get current user profile
   */
  getProfile: async (): Promise<User> => {
    const response = await apiClient.get<User>(endpoints.auth.profile);
    return response.data;
  },
};
