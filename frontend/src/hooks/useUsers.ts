import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { usersService } from '@/services/users.service';
import { queryKeys } from '@/config/query-keys.config';
import type { NewPerson, People, PeopleFilters, Person, PersonChanges } from '@/types/user.types';

export const usersQuery = (filters: PeopleFilters) =>
  queryOptions({
    queryKey: [...queryKeys.users.list(), filters],
    queryFn: () => usersService.list(filters),
  });

export const useUsers = (filters: PeopleFilters): UseQueryResult<People> =>
  useQuery({ ...usersQuery(filters), placeholderData: keepPreviousData });

function usePersonMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, Error, Input> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users.all }),
        // Connector Settings shows who can see a project
        queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.people() }),
      ]),
  });
}

export const useAddPerson = (): UseMutationResult<
  Person & { tempPassword: string },
  Error,
  NewPerson
> => usePersonMutation((person) => usersService.create(person));

export const useChangePerson = (): UseMutationResult<
  Person,
  Error,
  { id: string; changes: PersonChanges }
> => usePersonMutation(({ id, changes }) => usersService.update(id, changes));

export const useRemovePerson = (): UseMutationResult<void, Error, string> =>
  usePersonMutation((id) => usersService.remove(id));

export const useNewPassword = (): UseMutationResult<{ tempPassword: string }, Error, string> =>
  usePersonMutation((id) => usersService.resetPassword(id));
