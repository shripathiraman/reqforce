import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { Coverage, ModuleCoverage, TicketCoverage } from '@/types/coverage.types';

export const coverageService = {
  async getCoverage(): Promise<Coverage> {
    const [summary, tickets] = await Promise.all([
      apiClient.get<{ modules: ModuleCoverage[] }>(endpoints.coverage.summary),
      apiClient.get<TicketCoverage[]>(endpoints.coverage.tickets),
    ]);
    return { modules: summary.data.modules, tickets: tickets.data };
  },
};
