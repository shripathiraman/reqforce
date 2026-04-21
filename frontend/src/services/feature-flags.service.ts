import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { FeatureFlag, FeatureFlagKey } from '@/config/feature-flags.config';

export interface FeatureFlagsSettingsResponse {
  flags: Record<string, FeatureFlag>;
  lastUpdated: string;
}

export interface UpdateFeatureFlagsPayload {
  flags: Record<FeatureFlagKey, FeatureFlag>;
}

export const featureFlagsService = {
  async get(): Promise<FeatureFlagsSettingsResponse> {
    const response = await apiClient.get<FeatureFlagsSettingsResponse>(endpoints.settings.featureFlags);
    return response.data;
  },

  async update(payload: UpdateFeatureFlagsPayload): Promise<FeatureFlagsSettingsResponse> {
    const response = await apiClient.patch<FeatureFlagsSettingsResponse>(
      endpoints.settings.featureFlags,
      payload,
    );
    return response.data;
  },

  async reset(): Promise<FeatureFlagsSettingsResponse> {
    const response = await apiClient.post<FeatureFlagsSettingsResponse>(
      endpoints.settings.featureFlagsReset,
    );
    return response.data;
  },
};
