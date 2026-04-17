import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useChatHistory } from '@/hooks/useChat';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useChat hooks', () => {
  it('useChatHistory fetches chat history', async () => {
    const { result } = renderHook(() => useChatHistory(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(Array.isArray(result.current.data)).toBe(true);
    expect(result.current.data).toHaveLength(1);
  });

  it('useChatHistory starts in loading state', () => {
    const { result } = renderHook(() => useChatHistory(), { wrapper: createWrapper() });
    expect(result.current.isPending).toBe(true);
  });

  it('useChatHistory accepts a conversationId param', async () => {
    const { result } = renderHook(() => useChatHistory('conv-123'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBeDefined();
  });

  it('useChatHistory does not fetch when disabled', () => {
    const { result } = renderHook(() => useChatHistory(undefined, false), { wrapper: createWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
  });
});
