/**
 * Users Service
 * Handles user management and listing
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { User, UserStatus } from '@/types/user.types';
import type { PaginatedResponse } from '@/types/api.types';

type UserRecord = {
  id: string;
  email: string;
  name?: string;
  role: User['role'];
  status?: UserStatus;
  createdAt?: string;
  updatedAt?: string;
};

type UsersResponse = {
  data?: UserRecord[];
  pagination?: PaginatedResponse<User>['pagination'];
};

type CreateUserPayload = Partial<User> & {
  password?: string;
  setupMethod?: 'temp_password' | 'send_email';
  requirePasswordReset?: boolean;
};

type CreateUserResponse = User & {
  tempPassword?: string;
};

const normalizeUser = (user: UserRecord): User => {
  const safeName = String(user.name ?? '').trim();
  const [firstName, ...rest] = safeName.split(/\s+/).filter(Boolean);

  return {
    id: user.id,
    email: user.email,
    name: safeName,
    firstName: firstName ?? '',
    lastName: rest.join(' '),
    role: user.role,
    status: user.status ?? 'active',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

export const usersService = {
  /**
   * Get list of all users (admin only)
   */
  list: async (page = 1, limit = 10): Promise<PaginatedResponse<User>> => {
    const response = await apiClient.get<UsersResponse>(endpoints.users.list, {
      params: { page, pageSize: limit },
    });
    return {
      data: Array.isArray(response.data?.data) ? response.data.data.map(normalizeUser) : [],
      items: Array.isArray(response.data?.data) ? response.data.data.map(normalizeUser) : [],
      total: Number(response.data?.pagination?.total ?? 0),
      page: Number(response.data?.pagination?.page ?? page),
      limit: Number(response.data?.pagination?.pageSize ?? limit),
      pagination: response.data?.pagination,
    };
  },

  /**
   * Get every user (admin only). The API returns at most 100 users in a page.
   */
  listAll: async (): Promise<User[]> => {
    const pageSize = 100;
    const first = await usersService.list(1, pageSize);
    const otherPages = Array.from(
      { length: Math.max(Math.ceil(first.total / pageSize) - 1, 0) },
      (_, index) => usersService.list(index + 2, pageSize),
    );
    return [first, ...(await Promise.all(otherPages))].flatMap((page) => page.data ?? []);
  },

  /**
   * Get user by ID
   */
  getById: async (id: string): Promise<User> => {
    const response = await apiClient.get<UserRecord>(endpoints.users.detail(id));
    return normalizeUser(response.data);
  },

  /**
   * Create a new user
   */
  create: async (userData: CreateUserPayload): Promise<CreateUserResponse> => {
    const response = await apiClient.post<UserRecord & { tempPassword?: string }>(
      endpoints.users.create,
      userData,
    );
    const { tempPassword, ...userRecord } = response.data;
    return { ...normalizeUser(userRecord), tempPassword };
  },

  /**
   * Update user data
   */
  update: async (id: string, userData: Partial<User>): Promise<User> => {
    const response = await apiClient.patch<UserRecord>(endpoints.users.update(id), userData);
    return normalizeUser(response.data);
  },

  /**
   * Delete a user (soft delete)
   */
  delete: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.users.delete(id));
  },

  /**
   * Activate a pending user
   */
  activate: async (id: string): Promise<User> => {
    const response = await apiClient.patch<UserRecord>(endpoints.users.update(id).replace(id, `${id}/activate`));
    return normalizeUser(response.data);
  },

  /**
   * Deactivate an active user
   */
  deactivate: async (id: string): Promise<User> => {
    const response = await apiClient.patch<UserRecord>(endpoints.users.update(id).replace(id, `${id}/deactivate`));
    return normalizeUser(response.data);
  },

  /**
   * Suspend a user
   */
  suspend: async (id: string): Promise<User> => {
    const response = await apiClient.patch<UserRecord>(endpoints.users.update(id).replace(id, `${id}/suspend`));
    return normalizeUser(response.data);
  },

  /**
   * Reactivate an inactive or suspended user
   */
  reactivate: async (id: string): Promise<User> => {
    const response = await apiClient.patch<UserRecord>(endpoints.users.update(id).replace(id, `${id}/reactivate`));
    return normalizeUser(response.data);
  },

  /**
   * Admin reset a user's password — generates a new temp password server-side
   * and returns it once for the admin to share securely.
   */
  resetPassword: async (id: string): Promise<{ tempPassword: string }> => {
    const response = await apiClient.post<{ tempPassword: string }>(
      endpoints.users.resetPassword(id),
    );
    return response.data;
  },

  /**
   * Export users as CSV file download
   */
  exportCsv: async (): Promise<void> => {
    const response = await apiClient.get(endpoints.users.export, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
