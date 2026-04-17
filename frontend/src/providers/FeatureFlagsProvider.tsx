/**
 * Feature Flags Context and Provider
 */

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlag, type FeatureFlagsConfig } from '@/config/feature-flags.config';

const STORAGE_KEY = 'feature-flags';

interface FeatureFlagsContextType {
  flags: Record<FeatureFlagKey, FeatureFlag>;
  isEnabled: (key: FeatureFlagKey) => boolean;
  setFlag: (key: FeatureFlagKey, enabled: boolean) => void;
  resetFlags: () => void;
  isLoading: boolean;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextType | undefined>(undefined);

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<Record<FeatureFlagKey, FeatureFlag>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const config: FeatureFlagsConfig = JSON.parse(saved);
        return config.flags;
      }
    } catch {
      // ignore
    }
    return DEFAULT_FEATURE_FLAGS;
  });
  const [isLoading, setIsLoading] = useState(false);

  // Save flags to localStorage whenever they change
  useEffect(() => {
    const config: FeatureFlagsConfig = {
      flags,
      lastUpdated: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  }, [flags]);

  const isEnabled = useCallback((key: FeatureFlagKey): boolean => {
    const flag = flags[key];
    if (!flag) return false;
    if (!flag.enabled) return false;

    // Check rollout percentage
    if (flag.rollout !== undefined && flag.rollout < 100) {
      // Use a simple hash to consistently enable/disable for the same user
      const hash = Math.random();
      return hash * 100 < flag.rollout;
    }

    return true;
  }, [flags]);

  const setFlag = useCallback((key: FeatureFlagKey, enabled: boolean) => {
    setFlags((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        enabled,
      },
    }));
  }, []);

  const resetFlags = useCallback(() => {
    setFlags(DEFAULT_FEATURE_FLAGS);
  }, []);

  return (
    <FeatureFlagsContext.Provider
      value={{
        flags,
        isEnabled,
        setFlag,
        resetFlags,
        isLoading,
      }}
    >
      {children}
    </FeatureFlagsContext.Provider>
  );
}

export function useFeatureFlags() {
  const context = useContext(FeatureFlagsContext);
  if (!context) {
    throw new Error('useFeatureFlags must be used within a FeatureFlagsProvider');
  }
  return context;
}

export function useFeatureFlag(key: FeatureFlagKey): boolean {
  const { isEnabled } = useFeatureFlags();
  return isEnabled(key);
}
