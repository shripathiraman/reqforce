import { http, HttpResponse } from 'msw';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import { readSignedOutReason, saveLimits } from '@/utils/session';
import { server } from '../mocks/server';

const refuse = () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 });

beforeEach(() => {
  // From another page the client loads the sign-in page, which jsdom cannot do
  window.history.replaceState(null, '', '/login');
  localStorage.setItem('access_token', 'synthetic');
  server.use(http.all('*/auth/*', refuse));
});

afterEach(() => localStorage.clear());

it('forgets a session that the API refuses', async () => {
  await expect(apiClient.get(endpoints.auth.profile)).rejects.toThrow();

  expect(localStorage.getItem('access_token')).toBeNull();
  expect(readSignedOutReason()).toBe('ended');
});

it('knows that the reason was a lack of activity, for example after the computer slept', async () => {
  saveLimits({ idleSecondsLeft: -60, secondsLeft: 3600 });

  await expect(apiClient.get(endpoints.auth.profile)).rejects.toThrow();

  expect(readSignedOutReason()).toBe('idle');
});

it('keeps a new session when an answer to the earlier one arrives late', async () => {
  const late = apiClient.get(endpoints.auth.profile);
  server.use(
    http.get('*/auth/me', () => {
      localStorage.setItem('access_token', 'new');
      return refuse();
    }),
  );

  await expect(late).rejects.toThrow();

  expect(localStorage.getItem('access_token')).toBe('new');
});

it('does not end a session because of a wrong password', async () => {
  await expect(apiClient.post(endpoints.auth.login, {})).rejects.toThrow();

  expect(localStorage.getItem('access_token')).toBe('synthetic');
});
