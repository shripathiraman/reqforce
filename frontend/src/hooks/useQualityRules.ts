import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { qualityRulesService } from '@/services/quality-rules.service';

export const useQualityRules = () =>
  useQuery({ queryKey: queryKeys.qualityRules.all, queryFn: qualityRulesService.get });

function useChange<Input>(change: (input: Input) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.qualityRules.all }),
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

export const useSaveLimits = () => useChange(qualityRulesService.saveLimits);

export const useInstructions = (ruleSetId: string) =>
  useQuery({
    queryKey: queryKeys.qualityRules.instructions(ruleSetId),
    queryFn: () => qualityRulesService.getInstructions(ruleSetId),
    enabled: !!ruleSetId,
  });

export const useSaveInstructions = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, prompt }: { id: string; prompt: string }) =>
      qualityRulesService.saveInstructions(id, prompt),
    onSuccess: (_saved, { id, prompt }) =>
      queryClient.setQueryData(queryKeys.qualityRules.instructions(id), prompt),
  });
};
