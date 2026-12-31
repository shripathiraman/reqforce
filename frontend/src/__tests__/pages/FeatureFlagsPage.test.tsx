import { focusManager } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'sonner';
import { FlagsPage } from '@/pages/admin/flags/FlagsPage';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const FLAGS = 'http://localhost:3000/api/v1/settings/feature-flags';
const admin = {
  id: 'u-1',
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Admin',
  role: 'admin' as const,
};

/** What the server holds: only the flags that an admin has changed. */
let stored: Record<string, unknown>;
const bulkOff = {
  bulk_operations: {
    key: 'bulk_operations',
    name: 'Bulk Operations',
    description: 'Perform bulk actions on multiple test cases',
    enabled: false,
    rollout: 100,
    category: 'core',
  },
};

beforeEach(() => {
  stored = {};
  server.use(http.get(FLAGS, () => HttpResponse.json({ flags: stored })));
});

afterEach(() => localStorage.clear());

function signedIn() {
  localStorage.setItem('access_token', 't');
  localStorage.setItem('user', JSON.stringify(admin));
}

function SignIn() {
  const { login } = useAuth();
  return (
    <button type="button" onClick={() => login('t', admin)}>
      Sign in
    </button>
  );
}

function showPage() {
  const view = render(
    <AuthProvider>
      <FeatureFlagsProvider>
        <SignIn />
        <FlagsPage />
        <Toaster />
      </FeatureFlagsProvider>
    </AuthProvider>,
    { wrapper: createWrapper() },
  );
  return { ...view, user: userEvent.setup() };
}

const bulk = (state: 'on' | 'off') =>
  screen.findByRole('switch', { name: 'Bulk Operations', checked: state === 'on' });

it('drops an old saved copy when another admin has reset the flags', async () => {
  signedIn();
  localStorage.setItem('feature-flags', JSON.stringify({ flags: bulkOff }));

  showPage();

  expect(await bulk('on')).toBeInTheDocument();
});

it('reads the flags when a person signs in, without a page refresh', async () => {
  stored = bulkOff;
  const { user } = showPage();

  await user.click(screen.getByRole('button', { name: 'Sign in' }));

  expect(await bulk('off')).toBeInTheDocument();
});

it('shows an open page a change when the person comes back to it', async () => {
  signedIn();
  showPage();
  await bulk('on');

  stored = bulkOff;
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  expect(await bulk('off')).toBeInTheDocument();
  focusManager.setFocused(undefined);
});

it('saves a change for everyone', async () => {
  signedIn();
  server.use(
    http.patch(FLAGS, async ({ request }) => {
      stored = ((await request.json()) as { flags: Record<string, unknown> }).flags;
      return HttpResponse.json({ flags: stored });
    }),
  );
  const { user } = showPage();

  await user.click(await bulk('on'));

  expect(await bulk('off')).toBeInTheDocument();
  expect(stored.bulk_operations).toMatchObject({ enabled: false });
});

it('turns the switch back and says so when a change is not saved', async () => {
  signedIn();
  server.use(http.patch(FLAGS, () => new HttpResponse(null, { status: 500 })));
  const { user } = showPage();

  await user.click(await bulk('on'));

  expect(
    await screen.findByText('The change to the feature flags was not saved. Try again.'),
  ).toBeInTheDocument();
  expect(await bulk('on')).toBeInTheDocument();
});

it('keeps the flags and says so when a reset fails', async () => {
  signedIn();
  stored = bulkOff;
  server.use(http.post(`${FLAGS}/reset`, () => new HttpResponse(null, { status: 500 })));
  const { user } = showPage();
  await bulk('off');

  await user.click(screen.getByRole('button', { name: 'Reset All' }));

  expect(
    await screen.findByText('The change to the feature flags was not saved. Try again.'),
  ).toBeInTheDocument();
  expect(await bulk('off')).toBeInTheDocument();
});

it('offers only switches that change something', async () => {
  signedIn();
  showPage();
  await bulk('on');

  expect(screen.getAllByRole('switch')).toHaveLength(9);
  for (const name of ['Floating Chatbot Widget', 'Webhook Integration', 'Custom Fields']) {
    expect(screen.queryByRole('switch', { name })).not.toBeInTheDocument();
  }
});

it('has no WCAG 2.2 AA violations', async () => {
  signedIn();
  const { container } = showPage();
  await bulk('on');

  expect(await findWcagViolations(container)).toEqual([]);
});
