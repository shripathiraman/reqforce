import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSendMessage, useDeleteChatSession } from '@/hooks/useChatMutations';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useChatMutations hooks', () => {
  it('useSendMessage exposes mutate function', () => {
    const { result } = renderHook(() => useSendMessage(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
    expect(result.current.isPending).toBe(false);
  });

  it('useSendMessage sends a message and returns bot response', async () => {
    const { result } = renderHook(() => useSendMessage(), { wrapper: createWrapper() });

    act(() => {
      result.current.mutate({ content: 'Hello', sessionId: 'sess-1' });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ role: 'assistant', content: 'Hi there!' });
  });

  it('useDeleteChatSession exposes mutate function', () => {
    const { result } = renderHook(() => useDeleteChatSession(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
  });

  it('useDeleteChatSession deletes session successfully', async () => {
    const { result } = renderHook(() => useDeleteChatSession(), { wrapper: createWrapper() });

    act(() => result.current.mutate('sess-1'));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });
});
