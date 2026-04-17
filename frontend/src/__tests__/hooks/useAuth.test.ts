import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGetCurrentUser, useGetProfile } from '@/hooks/useAuth';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useAuth hooks', () => {
  it('useGetCurrentUser fetches and returns profile data', async () => {
    const { result } = renderHook(() => useGetCurrentUser(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ id: '1', email: 'test@example.com' });
  });

  it('useGetCurrentUser starts in loading state', () => {
    const { result } = renderHook(() => useGetCurrentUser(), { wrapper: createWrapper() });
    expect(result.current.isPending).toBe(true);
  });

  it('useGetProfile fetches profile when enabled', async () => {
    const { result } = renderHook(() => useGetProfile(true), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ email: 'test@example.com' });
  });

  it('useGetProfile does not fetch when disabled', () => {
    const { result } = renderHook(() => useGetProfile(false), { wrapper: createWrapper() });
    expect(result.current.isPending).toBe(true);
    expect(result.current.fetchStatus).toBe('idle');
  });
});
