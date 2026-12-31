import { createContext } from 'react';
import type { FeatureFlag, FeatureFlagKey } from '@/config/feature-flags.config';

export interface FeatureFlagsContextType {
  flags: Record<FeatureFlagKey, FeatureFlag>;
  isEnabled: (key: FeatureFlagKey) => boolean;
  setFlag: (key: FeatureFlagKey, enabled: boolean) => void;
  resetFlags: () => void;
}

export const FeatureFlagsContext = createContext<FeatureFlagsContextType | undefined>(undefined);
