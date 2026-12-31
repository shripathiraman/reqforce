import { useContext } from 'react';
import type { FeatureFlagKey } from '@/config/feature-flags.config';
import { FeatureFlagsContext } from '@/providers/featureFlagsContext';

export function useFeatureFlags() {
  const context = useContext(FeatureFlagsContext);
  if (!context) {
    throw new Error('useFeatureFlags must be used within a FeatureFlagsProvider');
  }
  return context;
}

export function useFeatureFlag(key: FeatureFlagKey): boolean {
  return useFeatureFlags().isEnabled(key);
}
