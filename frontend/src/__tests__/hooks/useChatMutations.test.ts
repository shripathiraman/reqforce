import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { http, HttpResponse } from 'msw';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/config/query-client';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSendMessage, useDeleteChatSession } from '@/hooks/useChatMutations';
import { server } from '../mocks/server';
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

it('sends a question once, because each try costs money and saves the question again', async () => {
  let requests = 0;
  server.use(
    http.post('http://localhost:3000/api/v1/chatbot/sessions/sess-1/messages', () => {
      requests += 1;
      return HttpResponse.json({ message: 'The AI provider did not answer' }, { status: 502 });
    }),
  );
  const { result } = renderHook(() => useSendMessage(), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
  });

  act(() => result.current.mutate({ content: 'Hello', sessionId: 'sess-1' }));

  await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 });
  expect(requests).toBe(1);
});
