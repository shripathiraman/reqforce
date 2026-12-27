import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { scoringConfigService, templatesService } from '@/services/scoring-config.service';
import { queryKeys } from '@/config/query-keys.config';
import type {
  ScoringTemplate,
  ProjectScoringConfig,
  ScoringConfigVersion,
  UpsertScoringConfigPayload,
  ConfigTestResult,
  ConfigTestPayload,
} from '@/types/scoring-config.types';

// ── Templates ────────────────────────────────────────────

export const useTemplates = (): UseQueryResult<ScoringTemplate[]> =>
  useQuery({
    queryKey: queryKeys.templates.list(),
    queryFn: () => templatesService.getAll(),
    staleTime: 10 * 60 * 1000,
  });

export const useBuiltinTemplates = (): UseQueryResult<ScoringTemplate[]> =>
  useQuery({
    queryKey: queryKeys.templates.builtin(),
    queryFn: () => templatesService.getBuiltin(),
    staleTime: 10 * 60 * 1000,
  });

export const useFilteredTemplates = (
  params: { industry?: string; tier?: string },
): UseQueryResult<ScoringTemplate[]> =>
  useQuery({
    queryKey: queryKeys.templates.filtered(params),
    queryFn: () => templatesService.getFiltered(params),
    staleTime: 10 * 60 * 1000,
  });

// ── Template Mutations ───────────────────────────────────

export const useCreateTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<ScoringTemplate>) => templatesService.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });
};

export const useUpdateTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ScoringTemplate> }) =>
      templatesService.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });
};

export const useDeleteTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => templatesService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });
};

export const useTemplatePrompt = (id: string, enabled = true) =>
  useQuery({
    queryKey: ['templates', id, 'prompt'],
    queryFn: () => templatesService.getPrompt(id),
    enabled: !!id && enabled,
    staleTime: 5 * 60 * 1000,
  });

export const useSyncTemplatePrompt = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, prompt }: { id: string; prompt: string }) =>
      templatesService.syncPrompt(id, prompt),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['templates', id, 'prompt'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });
};

// ── Scoring Config ───────────────────────────────────────

export const useScoringConfig = (
  projectId: string,
  enabled = true,
): UseQueryResult<ProjectScoringConfig> =>
  useQuery({
    queryKey: queryKeys.scoringConfig.detail(projectId),
    queryFn: () => scoringConfigService.get(projectId),
    enabled: enabled && !!projectId,
    staleTime: 2 * 60 * 1000,
    retry: (failureCount, error: unknown) => {
      // Don't retry 404 — means no config exists yet
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404) return false;
      return failureCount < 2;
    },
  });

export const useScoringConfigHistory = (
  projectId: string,
  enabled = true,
): UseQueryResult<ScoringConfigVersion[]> =>
  useQuery({
    queryKey: queryKeys.scoringConfig.history(projectId),
    queryFn: () => scoringConfigService.getHistory(projectId),
    enabled: enabled && !!projectId,
    staleTime: 30 * 1000,
  });

// ── Mutations ────────────────────────────────────────────

export const useSaveScoringConfig = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      payload,
      isNew,
    }: {
      payload: UpsertScoringConfigPayload;
      isNew: boolean;
    }) => {
      if (isNew) {
        return scoringConfigService.create(projectId, payload);
      }
      return scoringConfigService.update(projectId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.scoringConfig.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.scoringConfig.history(projectId) });
    },
  });
};

export const useRollbackScoringConfig = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (versionId: string) => scoringConfigService.rollback(projectId, versionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.scoringConfig.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.scoringConfig.history(projectId) });
    },
  });
};

export const useTestScoringConfig = (projectId: string) =>
  useMutation<ConfigTestResult[], Error, ConfigTestPayload>({
    mutationFn: (payload) => scoringConfigService.test(projectId, payload),
  });
