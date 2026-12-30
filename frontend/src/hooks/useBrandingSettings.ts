import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { brandingService } from '@/services/branding.service';

export function useBrandingSettings() {
  return useQuery({ queryKey: queryKeys.branding, queryFn: brandingService.get });
}

export function useSaveBranding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: brandingService.replace,
    onSuccess: (saved) => queryClient.setQueryData(queryKeys.branding, saved),
  });
}
