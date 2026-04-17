import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useDashboard, useDashboardActivity, useDashboardTokenUsage } from '@/hooks/useDashboard';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useDashboard hooks', () => {
  it('useDashboard fetches dashboard data', async () => {
    const { result } = renderHook(() => useDashboard(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });

  it('useDashboard starts in loading state', () => {
    const { result } = renderHook(() => useDashboard(), { wrapper: createWrapper() });
    expect(result.current.isPending).toBe(true);
  });

  it('useDashboard does not fetch when disabled', () => {
    const { result } = renderHook(() => useDashboard(undefined, false), { wrapper: createWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('useDashboardActivity fetches activity data', async () => {
    const { result } = renderHook(() => useDashboardActivity(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });

  it('useDashboardTokenUsage fetches token usage data', async () => {
    const { result } = renderHook(() => useDashboardTokenUsage(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });
});
