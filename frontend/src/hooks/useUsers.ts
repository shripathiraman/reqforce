import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { usersService } from '@/services/users.service';
import { queryKeys } from '@/config/query-keys.config';
import type { PaginatedResponse } from '@/types/api.types';
import type { User } from '@/types/user.types';

export const useUsers = (page = 1, limit = 20): UseQueryResult<PaginatedResponse<User>> => {
  return useQuery({
    queryKey: [...queryKeys.users.list(), page, limit],
    queryFn: () => usersService.list(page, limit),
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

export const useAllUsers = (enabled = true): UseQueryResult<User[]> => {
  return useQuery({
    queryKey: queryKeys.users.everyone(),
    queryFn: () => usersService.listAll(),
    enabled,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};
