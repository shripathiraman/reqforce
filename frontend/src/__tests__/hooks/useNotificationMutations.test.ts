import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useMarkAsRead } from '@/hooks/useNotificationQueries';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

describe('useMarkAsRead', () => {
  it('marks one notification as read the way the API accepts it', async () => {
    // backend-py takes only PATCH on this route and answers POST with 405
    server.use(
      http.patch('*/notifications/n-1/read', () => HttpResponse.json({ id: 'n-1', isRead: true })),
      http.post('*/notifications/n-1/read', () => new HttpResponse(null, { status: 405 })),
    );
    const { result } = renderHook(() => useMarkAsRead(), { wrapper: createWrapper() });

    act(() => result.current.mutate('n-1'));

    await waitFor(() => expect(result.current.isIdle || result.current.isPending).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data).toMatchObject({ id: 'n-1', isRead: true });
  });
});
