import { apiClient } from './api.client';
import type {
  ChangePasswordInput,
  JiraTokenInput,
  LlmKeysInput,
} from '@/schemas/profile.schemas';

export interface ProfileResponse {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'qa_lead' | 'qa_tester' | 'viewer';
  status: 'pending' | 'active' | 'inactive' | 'suspended' | 'deleted';
  createdAt: string;
  updatedAt: string;
  hasJiraApiToken: boolean;
  hasPersonalPrimaryKey: boolean;
  hasPersonalFallbackKey: boolean;
  orgPrimaryProvider: string;
  orgFallbackProvider: string;
}

export const profileService = {
  /**
   * Get the current user's profile
   */
  async getProfile(): Promise<ProfileResponse> {
    const response = await apiClient.get<ProfileResponse>('/profile/me');
    return response.data;
  },

  /**
   * Change the current user's password
   */
  async changePassword(data: ChangePasswordInput): Promise<{ message: string }> {
    const response = await apiClient.patch<{ message: string }>(
      '/profile/me/password',
      {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      }
    );
    return response.data;
  },

  async updateMyJiraToken(data: JiraTokenInput): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>(
      '/profile/me/jira-token',
      data,
    );
    return response.data;
  },

  async updateMyLlmKeys(data: LlmKeysInput): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>(
      '/profile/me/llm-keys',
      data,
    );
    return response.data;
  },

};
