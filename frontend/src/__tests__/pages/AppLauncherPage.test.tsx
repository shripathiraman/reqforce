import { APPS, getAppEntryPath, getVisibleNavItems } from '@/config/apps.config';
import { getVisibleSections } from '@/config/navigation.config';
import { http, HttpResponse } from 'msw';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { UserMenu } from '@/components/layout/UserMenu';
import { useRecordRecentPage } from '@/hooks/useRecentPages';
import { AppLauncherPage } from '@/pages/launcher/AppLauncherPage';
import { AuthProvider } from '@/providers/AuthProvider';
import type { UserRole } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const FLAGS = 'http://localhost:3000/api/v1/settings/feature-flags';

/** Any page inside the app: it has the profile menu, and visits to it are remembered. */
function OtherPage() {
  useRecordRecentPage();
  return <UserMenu />;
}

function signIn(role: UserRole, id = '1') {
  localStorage.setItem('access_token', 'token');
  localStorage.setItem(
    'user',
    JSON.stringify({ id, email: 'asha@example.com', firstName: 'Asha', lastName: 'Rao', role }),
  );
}

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <FeatureFlagsProvider>
          <ThemeProvider>
            <Routes>
              <Route path="/apps" element={<AppLauncherPage />} />
              <Route path="/profile" element={<h1>Profile page</h1>} />
              <Route path="*" element={<OtherPage />} />
            </Routes>
          </ThemeProvider>
        </FeatureFlagsProvider>
      </AuthProvider>
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
}

function renderPage(role: UserRole = 'admin') {
  signIn(role);
  return { ...open('/apps'), user: userEvent.setup() };
}

const modules = () => within(screen.getByRole('list', { name: 'Modules' }));

beforeEach(() => {
  server.use(http.get(FLAGS, () => HttpResponse.json({ flags: {} })));
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
});

describe('AppLauncherPage', () => {
  it('shows the product name and tagline', () => {
    renderPage();

    expect(screen.getByText('Qyntra')).toBeInTheDocument();
    expect(screen.getByText('Engineering Quality with Intelligence.')).toBeInTheDocument();
  });

  it('links to the first page of each module', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Where are you working today?',
    );
    expect(modules().getAllByRole('link')).toHaveLength(6);
    expect(modules().getByRole('link', { name: /^Workspace/ })).toHaveAttribute(
      'href',
      '/jira-tickets',
    );
  });

  it('says how many pages a module has for this person', () => {
    renderPage('qa_tester');

    expect(modules().getByRole('link', { name: /^Workspace/ })).toHaveTextContent('6 pages');
    // Token Usage is the third page, and only admins may open it.
    expect(modules().getByRole('link', { name: /^Dashboard/ })).toHaveTextContent('2 pages');
    expect(modules().getByRole('link', { name: /^AI Assistant/ })).toHaveTextContent('1 page');
  });

  it('takes a lead BA to Connector Settings, and does not offer a BA / QA the admin module', () => {
    const { unmount } = renderPage('qa_lead');

    const admin = modules().getByRole('link', { name: /^Admin Console/ });
    expect(admin).toHaveAttribute('href', '/admin/jira');
    expect(admin).toHaveTextContent('2 pages');
    unmount();
    renderPage('qa_tester');
    expect(modules().queryByRole('link', { name: /^Admin Console/ })).not.toBeInTheDocument();
  });

  it('has no WCAG 2.2 AA violations', async () => {
    signIn('admin');
    open('/hitl').unmount();
    const { container } = open('/apps');
    expect(await findWcagViolations(container)).toEqual([]);
  });
});

describe('Pick up where you left off', () => {
  const recent = () =>
    within(screen.getByRole('list', { name: 'Pick up where you left off' }))
      .getAllByRole('link')
      .map((link) => link.textContent);

  it('is not shown before the first visit to a page', () => {
    renderPage();
    expect(screen.queryByText('Pick up where you left off')).not.toBeInTheDocument();
  });

  it('lists the last three pages, newest first, each once', () => {
    signIn('admin');
    for (const path of ['/dashboard', '/hitl', '/exports', '/admin/users', '/hitl']) {
      open(path).unmount();
    }
    open('/apps');

    expect(recent()).toEqual([
      'Workspace / Review Queue',
      'Admin Console / User Management',
      'Workspace / Exports',
    ]);
  });

  it('leaves out pages of another person and pages this role may not open', () => {
    signIn('admin', '2');
    open('/exports').unmount();
    signIn('admin');
    open('/hitl').unmount();
    open('/admin/users').unmount();
    signIn('viewer');
    open('/apps');

    expect(recent()).toEqual(['Workspace / Review Queue']);
  });
});

describe('The Admin Console for a lead BA', () => {
  it('has the users and the connectors', () => {
    const admin = APPS.find((app) => app.id === 'admin')!;

    expect(getVisibleNavItems(admin, 'qa_lead').map(({ path }) => path)).toEqual([
      '/admin/jira',
      '/admin/users',
    ]);
    expect(getAppEntryPath(admin, 'qa_lead')).toBe('/admin/jira');
    const paths = (role: UserRole) =>
      getVisibleSections(role).flatMap(({ items }) => items.map(({ path }) => path));
    expect(paths('qa_lead').filter((path) => path.startsWith('/admin'))).toEqual([
      '/admin/users',
      '/admin/jira',
    ]);
    expect(paths('qa_tester').filter((path) => path.startsWith('/admin'))).toEqual([]);
    expect(paths('admin')).toContain('/admin/users');
  });
});

describe('Profile icon', () => {
  const openMenu = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Account menu, Asha Rao, AR' }));

  it('shows who is signed in and opens their profile', async () => {
    const { user } = renderPage();

    await openMenu(user);
    expect(await screen.findByText('asha@example.com')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Profile and settings' }));

    expect(screen.getByRole('heading', { name: 'Profile page' })).toBeInTheDocument();
  });

  it('changes the theme', async () => {
    renderPage();
    // jsdom has no layout, so a moving pointer would close the submenu on its way there
    const user = userEvent.setup({ skipHover: true });

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: 'Theme Light' }));
    const themes = within(await screen.findByRole('group', { name: 'Theme' }));
    expect(themes.getByRole('menuitemradio', { name: 'Light' })).toBeChecked();
    await user.click(themes.getByRole('menuitemradio', { name: 'Dark' }));

    expect(document.documentElement).toHaveClass('dark');
  });

  it('hides the theme when dark mode is switched off', async () => {
    server.use(
      http.get(FLAGS, () => HttpResponse.json({ flags: { dark_mode: { enabled: false } } })),
    );
    const { user } = renderPage();
    await openMenu(user);

    await screen.findByRole('menuitem', { name: 'Sign out' });
    await vi.waitFor(() =>
      expect(screen.queryByRole('menuitem', { name: /^Theme/ })).not.toBeInTheDocument(),
    );
  });

  it('signs out', async () => {
    const { user } = renderPage();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));

    expect(localStorage.getItem('access_token')).toBeNull();
  });
});
