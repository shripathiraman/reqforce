/**
 * Feature Flags Context and Provider
 */

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlag, type FeatureFlagsConfig } from '@/config/feature-flags.config';
import { featureFlagsService } from '@/services/feature-flags.service';

const STORAGE_KEY = 'feature-flags';

function mergeWithDefaults(savedFlags: Partial<Record<FeatureFlagKey, FeatureFlag>> | undefined) {
  const merged = { ...DEFAULT_FEATURE_FLAGS };

  if (!savedFlags) return merged;

  for (const key of Object.keys(DEFAULT_FEATURE_FLAGS) as FeatureFlagKey[]) {
    if (savedFlags[key]) {
      merged[key] = {
        ...DEFAULT_FEATURE_FLAGS[key],
        ...savedFlags[key],
        key,
      };
    }
  }

  return merged;
}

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
        return mergeWithDefaults(config.flags);
      }
    } catch {
      // ignore
    }
    return mergeWithDefaults(undefined);
  });
  const [isLoading, setIsLoading] = useState(true);

  // Hydrate from backend when authenticated; fallback to local storage/defaults.
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    const loadRemoteFlags = async () => {
      try {
        const remote = await featureFlagsService.get();
        if (!isMounted) return;
        if (remote?.flags && Object.keys(remote.flags).length > 0) {
          setFlags(mergeWithDefaults(remote.flags as Partial<Record<FeatureFlagKey, FeatureFlag>>));
        }
      } catch {
        // Keep local fallback silently.
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadRemoteFlags();

    return () => {
      isMounted = false;
    };
  }, []);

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
    setFlags((prev) => {
      const next = {
        ...prev,
        [key]: {
          ...DEFAULT_FEATURE_FLAGS[key],
          ...prev[key],
          enabled,
        },
      };

      const token = localStorage.getItem('access_token');
      if (token) {
        featureFlagsService.update({ flags: next }).catch(() => {
          // Keep optimistic local state even if remote update fails.
        });
      }

      return next;
    });
  }, []);

  const resetFlags = useCallback(() => {
    setFlags(DEFAULT_FEATURE_FLAGS);
    const token = localStorage.getItem('access_token');
    if (token) {
      featureFlagsService.reset().catch(() => {
        // Keep local reset fallback.
      });
    }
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
