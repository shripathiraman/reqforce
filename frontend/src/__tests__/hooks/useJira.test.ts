import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  useJiraTickets,
  useJiraTicket,
  useJiraProjects,
  useJiraProject,
} from '@/hooks/useJira';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useJira hooks', () => {
  it('useJiraTickets fetches paginated tickets', async () => {
    const { result } = renderHook(() => useJiraTickets(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });

  it('useJiraTickets starts in loading state', () => {
    const { result } = renderHook(() => useJiraTickets(), { wrapper: createWrapper() });
    expect(result.current.isPending).toBe(true);
  });

  it('useJiraTickets does not fetch when disabled', () => {
    const { result } = renderHook(() => useJiraTickets(undefined, false), { wrapper: createWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('useJiraTicket fetches a single ticket by id', async () => {
    const { result } = renderHook(() => useJiraTicket('T-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });

  it('useJiraTicket does not fetch when id is empty', () => {
    const { result } = renderHook(() => useJiraTicket(''), { wrapper: createWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('useJiraProjects fetches projects list', async () => {
    const { result } = renderHook(() => useJiraProjects(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(Array.isArray(result.current.data)).toBe(true);
  });

  it('useJiraProject fetches a single project', async () => {
    const { result } = renderHook(() => useJiraProject('P-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });
});
