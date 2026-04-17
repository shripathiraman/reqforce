import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useLogin, useLogout, useSignup } from '@/hooks/useAuthMutations';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useAuthMutations hooks', () => {
  it('useLogin exposes mutate function', () => {
    const { result } = renderHook(() => useLogin(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
    expect(result.current.isPending).toBe(false);
  });

  it('useLogin mutates and returns access token', async () => {
    const { result } = renderHook(() => useLogin(), { wrapper: createWrapper() });

    act(() => {
      result.current.mutate({ email: 'test@example.com', password: 'pass' });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ accessToken: 'mock-token' });
  });

  it('useLogout exposes mutate function', () => {
    const { result } = renderHook(() => useLogout(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
  });

  it('useLogout mutates successfully', async () => {
    const { result } = renderHook(() => useLogout(), { wrapper: createWrapper() });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('useSignup exposes mutate function', () => {
    const { result } = renderHook(() => useSignup(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
  });

  it('useSignup mutates and returns user', async () => {
    const { result } = renderHook(() => useSignup(), { wrapper: createWrapper() });

    act(() => {
      result.current.mutate({ name: 'New User', email: 'new@example.com', password: 'pass' });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ accessToken: 'mock-token' });
  });
});
