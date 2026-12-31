/**
 * The feature flags, for every component
 */

import { useCallback, useMemo, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagKey, type FeatureFlag } from '@/config/feature-flags.config';
import { queryKeys } from '@/config/query-keys.config';
import { useAuth } from '@/providers/AuthProvider';
import { featureFlagsService } from '@/services/feature-flags.service';
import { FeatureFlagsContext } from './featureFlagsContext';

/** The last answer of the server, for before the next one arrives */
const STORAGE_KEY = 'feature-flags';

/** The flags that an admin has changed */
type SavedFlags = Partial<Record<string, FeatureFlag>>;

function readCopy(): SavedFlags {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').flags ?? {};
  } catch {
    return {};
  }
}

function keepCopy(flags: SavedFlags) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ flags }));
}

function mergeWithDefaults(saved: SavedFlags) {
  const merged = { ...DEFAULT_FEATURE_FLAGS };
  for (const key of Object.keys(DEFAULT_FEATURE_FLAGS) as FeatureFlagKey[]) {
    if (saved[key]) {
      merged[key] = { ...DEFAULT_FEATURE_FLAGS[key], ...saved[key], key };
    }
  }
  return merged;
}

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys.featureFlags(user?.id), [user?.id]);

  const { data } = useQuery({
    queryKey,
    queryFn: async () => {
      const { flags } = await featureFlagsService.get();
      keepCopy(flags);
      return flags as SavedFlags;
    },
    enabled: isAuthenticated,
    // An admin can change a flag while this page is open
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const flags = useMemo(() => mergeWithDefaults(data ?? readCopy()), [data]);

  /** `null` puts every flag back to its default */
  const { mutate: save } = useMutation({
    // One at a time, so that the server ends with the last choice
    scope: { id: 'feature-flags' },
    mutationFn: (next: Record<FeatureFlagKey, FeatureFlag> | null) =>
      next ? featureFlagsService.update({ flags: next }) : featureFlagsService.reset(),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<SavedFlags>(queryKey);
      queryClient.setQueryData<SavedFlags>(queryKey, next ?? {});
      return { previous };
    },
    onSuccess: (response) => keepCopy(response.flags),
    onError: (_error, _next, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      else void queryClient.resetQueries({ queryKey });
      toast.error('The change to the feature flags was not saved. Try again.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  const isEnabled = useCallback((key: FeatureFlagKey) => flags[key]?.enabled ?? false, [flags]);

  const setFlag = useCallback(
    (key: FeatureFlagKey, enabled: boolean) => {
      const latest = mergeWithDefaults(queryClient.getQueryData<SavedFlags>(queryKey) ?? readCopy());
      save({ ...latest, [key]: { ...latest[key], enabled } });
    },
    [queryClient, queryKey, save],
  );

  const resetFlags = useCallback(() => save(null), [save]);

  return (
    <FeatureFlagsContext.Provider value={{ flags, isEnabled, setFlag, resetFlags }}>
      {children}
    </FeatureFlagsContext.Provider>
  );
}
