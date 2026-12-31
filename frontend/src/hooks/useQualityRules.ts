import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { qualityRulesService } from '@/services/quality-rules.service';

export const useQualityRules = () =>
  useQuery({ queryKey: queryKeys.qualityRules.all, queryFn: qualityRulesService.get });

/** Connector Settings shows the same data, so its copies are out of date too. */
function useChange<Input>(change: (input: Input) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () =>
      Promise.all(
        [queryKeys.qualityRules.all, queryKeys.templates.all, queryKeys.scoringConfig.all].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export const useSaveStandard = () => useChange(qualityRulesService.saveStandard);

export const useCreateRuleSet = () => useChange(qualityRulesService.create);

export const useSaveRuleSet = () =>
  useChange(
    ({ id, ...payload }: { id: string } & Parameters<typeof qualityRulesService.save>[1]) =>
      qualityRulesService.save(id, payload),
  );

export const useDeleteRuleSet = () => useChange(qualityRulesService.remove);

export const useAssignProject = () =>
  useChange(({ projectId, ruleSetId }: { projectId: string; ruleSetId: string | null }) =>
    qualityRulesService.assign(projectId, ruleSetId),
  );

export const usePreviewRules = () => useMutation({ mutationFn: qualityRulesService.preview });
