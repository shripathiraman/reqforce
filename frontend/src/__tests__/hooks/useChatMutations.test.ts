import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSendMessage, useClearChatHistory } from '@/hooks/useChatMutations';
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
      result.current.mutate({ message: 'Hello', conversationId: 'conv-1' });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ role: 'assistant', content: 'Hi there!' });
  });

  it('useClearChatHistory exposes mutate function', () => {
    const { result } = renderHook(() => useClearChatHistory(), { wrapper: createWrapper() });
    expect(typeof result.current.mutate).toBe('function');
  });

  it('useClearChatHistory clears history successfully', async () => {
    const { result } = renderHook(() => useClearChatHistory(), { wrapper: createWrapper() });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });
});
