import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { coverageService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type { Coverage } from '@/types/coverage.types';

export const useCoverage = (): UseQueryResult<Coverage> =>
  useQuery({
    queryKey: queryKeys.coverage.all,
    queryFn: () => coverageService.getCoverage(),
  });
