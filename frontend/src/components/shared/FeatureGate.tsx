/**
 * Feature Gate Component - Conditionally renders content based on feature flags
 */

import { ReactNode } from 'react';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';
import type { FeatureFlagKey } from '@/config/feature-flags.config';

interface FeatureGateProps {
  flag: FeatureFlagKey;
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * Gating component that only renders children if the feature flag is enabled
 */
export function FeatureGate({ flag, children, fallback = null }: FeatureGateProps) {
  const isEnabled = useFeatureFlag(flag);

  if (!isEnabled) {
    return fallback;
  }

  return children;
}
