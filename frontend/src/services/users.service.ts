import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { NewPerson, People, PeopleFilters, Person, PersonChanges } from '@/types/user.types';

export const usersService = {
  list: async (filters: PeopleFilters): Promise<People> =>
    (await apiClient.get<People>(endpoints.users.list, { params: filters })).data,

  create: async (person: NewPerson): Promise<Person & { tempPassword: string }> =>
    (await apiClient.post<Person & { tempPassword: string }>(endpoints.users.create, person)).data,

  /** What is left out stays as it is. */
  update: async (id: string, changes: PersonChanges): Promise<Person> =>
    (await apiClient.patch<Person>(endpoints.users.update(id), changes)).data,

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.users.delete(id));
  },

  /** The new password is only in this answer. */
  resetPassword: async (id: string): Promise<{ tempPassword: string }> =>
    (await apiClient.post<{ tempPassword: string }>(endpoints.users.resetPassword(id))).data,

  exportCsv: async (): Promise<void> => {
    const response = await apiClient.get<Blob>(endpoints.users.export, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  },
};
