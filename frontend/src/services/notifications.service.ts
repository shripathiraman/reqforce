/**
 * Notifications Service
 * Handles in-app notifications
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { Notification, NotificationFilters } from '@/types/notification.types';
import type { PaginatedResponse } from '@/types/api.types';

type NotificationsResponse = {
  data?: Notification[];
  pagination?: PaginatedResponse<Notification>['pagination'];
};

export const notificationsService = {
  /**
   * Get user notifications
   */
  list: async (filters?: NotificationFilters): Promise<PaginatedResponse<Notification>> => {
    const response = await apiClient.get<NotificationsResponse>(endpoints.notifications.list, {
      params: {
        page: filters?.page,
        pageSize: filters?.limit,
      },
    });
    return {
      data: response.data?.data ?? [],
      items: response.data?.data ?? [],
      total: Number(response.data?.pagination?.total ?? 0),
      page: Number(response.data?.pagination?.page ?? 1),
      limit: Number(response.data?.pagination?.pageSize ?? filters?.limit ?? 20),
      pagination: response.data?.pagination,
    };
  },

  /**
   * Mark a notification as read
   */
  markAsRead: async (id: string): Promise<Notification> => {
    const response = await apiClient.patch<Notification>(endpoints.notifications.markAsRead(id));
    return response.data;
  },

  /**
   * Mark all notifications as read
   */
  markAllAsRead: async (): Promise<void> => {
    await apiClient.post(endpoints.notifications.markAllAsRead);
  },

  getUnreadCount: async (): Promise<number> => {
    const response = await apiClient.get<{ count: number }>(endpoints.notifications.unreadCount);
    return Number(response.data?.count ?? 0);
  },
};
