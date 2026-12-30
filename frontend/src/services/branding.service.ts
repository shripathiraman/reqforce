import type { Branding } from '@/config/brand.config';
import { endpoints } from '@/config/api.config';
import { apiClient } from './api.client';

export const brandingService = {
  async get(): Promise<Branding> {
    return (await apiClient.get<Branding>(endpoints.settings.branding)).data;
  },

  async replace(branding: Branding): Promise<Branding> {
    return (await apiClient.put<Branding>(endpoints.settings.branding, branding)).data;
  },
};
