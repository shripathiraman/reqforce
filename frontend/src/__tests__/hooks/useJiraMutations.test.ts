import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSyncJiraTickets } from '@/hooks/useJiraMutations';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useJiraMutations hooks', () => {
  it('useSyncJiraTickets exposes mutate function', () => {
    const { result } = renderHook(() => useSyncJiraTickets(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
    expect(result.current.isPending).toBe(false);
  });

  it('useSyncJiraTickets syncs and returns result', async () => {
    const { result } = renderHook(() => useSyncJiraTickets(), { wrapper: createWrapper() });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ synced: 5, projects: ['P-1'], errors: [] });
  });
});
