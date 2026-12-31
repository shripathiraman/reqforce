/**
 * Authentication Service
 * Handles login, register, session activity, and logout
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { LoginCredentials, RegisterCredentials, ForgotPasswordCredentials, AuthResponse, SessionLimits, User } from '@/types/user.types';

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
   * Tell the API that the person did something, which extends the session
   */
  reportActivity: async (): Promise<SessionLimits> => {
    const response = await apiClient.post<SessionLimits>(endpoints.auth.activity);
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
   * End the session on the server
   */
  logout: async (): Promise<void> => {
    // Read now, because the caller clears it before the request leaves
    const token = localStorage.getItem('access_token');
    await apiClient.post(endpoints.auth.logout, undefined, {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  /**
   * Get current user profile
   */
  getProfile: async (): Promise<User> => {
    const response = await apiClient.get<User>(endpoints.auth.profile);
    return response.data;
  },
};
