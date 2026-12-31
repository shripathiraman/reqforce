import { http, HttpResponse } from 'msw';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { SessionTimeout } from '@/components/shared/SessionTimeout';
import { ProtectedRoute } from '@/components/shared/ProtectedRoute';
import { LoginPage } from '@/pages/auth/LoginPage';
import { AuthProvider } from '@/providers/AuthProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';

// The rules are in docs/specs/sessions.md
const API = 'http://localhost:3000/api/v1';
const HOUR = 60;

let signedInAt: number;
let reports: number;

/** Answers as the API does: 30 minutes from now, and 8 hours from the sign-in. */
const limits = () => ({
  idleSecondsLeft: 30 * 60,
  secondsLeft: 8 * 60 * 60 - (Date.now() - signedInAt) / 1000,
});

function pass(minutes: number) {
  act(() => {
    vi.setSystemTime(Date.now() + minutes * 60_000);
    // Browsers slow down timers in a hidden tab, so the app also looks when it is shown again
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

async function signIn() {
  const page = render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/apps" element={<label>Notes <input /></label>} />
          </Route>
        </Routes>
        <SessionTimeout />
        <Toaster />
      </AuthProvider>
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/email/i), 'asha@example.com');
  await user.type(screen.getByLabelText(/^password/i), 'Correct-horse-1');
  await user.click(screen.getByRole('button', { name: 'Sign In' }));
  await screen.findByLabelText('Notes');
  return { user, ...page };
}

/** Type something, and wait until the API knows. */
async function work(user: ReturnType<typeof userEvent.setup>) {
  const before = reports;
  await user.type(screen.getByLabelText('Notes'), 'a');
  pass(0);
  await waitFor(() => expect(reports).toBe(before + 1));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  signedInAt = Date.now();
  reports = 0;
  server.use(
    http.post(`${API}/auth/login`, () =>
      HttpResponse.json({
        accessToken: 'synthetic',
        session: limits(),
        user: { id: '1', email: 'asha@example.com', name: 'Asha Rao', role: 'viewer' },
      }),
    ),
    http.post(`${API}/auth/session/activity`, () => {
      reports += 1;
      return HttpResponse.json(limits());
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

it('warns two minutes before the end, and stays signed in on request', async () => {
  const { user } = await signIn();

  pass(27);
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  pass(1);
  expect(screen.getByRole('alertdialog', { name: 'Are you still there?' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Stay signed in' }));

  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  pass(27);
  expect(screen.getByLabelText('Notes')).toBeInTheDocument();
});

it('signs out after 30 minutes without activity, and says why', async () => {
  await signIn();

  pass(30);

  expect(await screen.findByRole('status')).toHaveTextContent(
    'You were signed out because there was no activity.',
  );
  expect(localStorage.getItem('access_token')).toBeNull();
});

it('does not count time before the last activity', async () => {
  const { user } = await signIn();

  pass(20);
  await work(user);
  pass(27);

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Notes')).toBeInTheDocument();
});

it('keeps the warning when somebody only touches the keyboard or mouse', async () => {
  const { user } = await signIn();
  pass(28);

  await user.keyboard('a');
  await user.pointer({ target: screen.getByRole('alertdialog') });
  pass(1);

  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  expect(reports).toBe(0);
});

it('counts Escape as a sign that somebody is there', async () => {
  const { user } = await signIn();
  pass(28);

  await user.keyboard('{Escape}');

  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  expect(reports).toBe(1);
});

it('can sign out from the warning, which also ends the session on the server', async () => {
  let token: string | null = null;
  server.use(
    http.post(`${API}/auth/logout`, ({ request }) => {
      token = request.headers.get('Authorization');
      return HttpResponse.json({ message: 'ok' });
    }),
  );
  const { user } = await signIn();
  pass(28);

  await user.click(screen.getByRole('button', { name: 'Sign out now' }));

  expect(await screen.findByRole('button', { name: 'Sign In' })).toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  await waitFor(() => expect(token).toBe('Bearer synthetic'));
});

it('says so when the server does not answer, and lets the person try again', async () => {
  server.use(http.post(`${API}/auth/session/activity`, () => HttpResponse.error(), { once: true }));
  const { user } = await signIn();
  pass(28);

  await user.click(screen.getByRole('button', { name: 'Stay signed in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
  await user.click(screen.getByRole('button', { name: 'Stay signed in' }));

  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
});

it('warns before the 8-hour maximum without a dialog, and then signs out', async () => {
  const { user } = await signIn();
  for (let minutes = 0; minutes < 7 * HOUR + 40; minutes += 20) {
    pass(20);
    await work(user);
  }

  pass(14);
  expect(screen.queryByText(/You will be signed out at/)).not.toBeInTheDocument();
  pass(1);
  expect(await screen.findByText(/You will be signed out at/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

  await work(user);
  pass(5);
  expect(await screen.findByRole('status')).toHaveTextContent('reached its maximum length');
});

it('tells a screen reader how much time is left, but not every second', async () => {
  await signIn();
  pass(28);
  const dialog = within(screen.getByRole('alertdialog'));

  expect(dialog.getByText('2:00')).toBeInTheDocument();
  expect(dialog.queryByText(/left$/)).not.toBeInTheDocument();
  pass(1);
  expect(dialog.getByText('1 minute left')).toBeInTheDocument();
});

it('has no WCAG 2.2 AA violations', async () => {
  const { baseElement } = await signIn();
  pass(28);

  expect(await findWcagViolations(baseElement)).toEqual([]);
});
