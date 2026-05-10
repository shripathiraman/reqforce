import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useChatMessages } from '@/hooks/useChat';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useChat hooks', () => {
  it('useChatMessages fetches chat history', async () => {
    const { result } = renderHook(() => useChatMessages('sess-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(Array.isArray(result.current.data)).toBe(true);
    expect(result.current.data).toHaveLength(1);
  });

  it('useChatMessages starts in loading state', () => {
    const { result } = renderHook(() => useChatMessages('sess-1'), { wrapper: createWrapper() });
    expect(result.current.isPending).toBe(true);
  });

  it('useChatMessages accepts a sessionId param', async () => {
    const { result } = renderHook(() => useChatMessages('conv-123'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });

  it('useChatMessages does not fetch when disabled', () => {
    const { result } = renderHook(() => useChatMessages(undefined, false), { wrapper: createWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
  });
});
