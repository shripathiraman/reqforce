import { readFileSync } from 'node:fs';
import { http, HttpResponse } from 'msw';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { TopBar } from '@/components/layout/TopBar';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { AuthProvider } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { MobileNavProvider } from '@/providers/MobileNavProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const FLAGS = 'http://localhost:3000/api/v1/settings/feature-flags';
const PREFERENCE = 'reqforge-theme';

let darkModeOnServer: boolean;
let osPrefersDark: boolean;
const osListeners = new Set<(event: { matches: boolean }) => void>();

const flags = () => ({ flags: { dark_mode: { enabled: darkModeOnServer } } });

function changeOsTheme(dark: boolean) {
  osPrefersDark = dark;
  act(() => osListeners.forEach((listener) => listener({ matches: dark })));
}

/** What the admin's Feature Flags page does */
function AdminSwitch() {
  const { isEnabled, setFlag } = useFeatureFlags();
  return (
    <button onClick={() => setFlag('dark_mode', !isEnabled('dark_mode'))}>Flip dark mode flag</button>
  );
}

function open() {
  localStorage.setItem('access_token', 'token');
  localStorage.setItem(
    'user',
    JSON.stringify({ id: '1', email: 'asha@example.com', firstName: 'Asha', lastName: 'Rao', role: 'admin' }),
  );
  const view = render(
    <MemoryRouter>
      <AuthProvider>
        <FeatureFlagsProvider>
          <ThemeProvider storageKey={PREFERENCE}>
            <MobileNavProvider>
              <TooltipProvider>
                <TopBar />
              </TooltipProvider>
              <AdminSwitch />
            </MobileNavProvider>
          </ThemeProvider>
        </FeatureFlagsProvider>
      </AuthProvider>
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  // jsdom has no layout, so a moving pointer would close the submenu on its way there.
  // The real pointer is checked in a browser.
  return { ...view, user: userEvent.setup({ skipHover: true }) };
}

type User = ReturnType<typeof userEvent.setup>;

const openMenu = (user: User) => user.click(screen.getByRole('button', { name: /^Account menu/ }));
const themeItem = () => screen.queryByRole('menuitem', { name: /^Theme/ });

async function openThemes(user: User) {
  await openMenu(user);
  await user.click(await screen.findByRole('menuitem', { name: /^Theme/ }));
  return within(await screen.findByRole('group', { name: 'Theme' }));
}

async function choose(user: User, name: 'Light' | 'Dark' | 'System') {
  const themes = await openThemes(user);
  await user.click(themes.getByRole('menuitemradio', { name }));
}

const root = () => document.documentElement;
const expectDark = () => vi.waitFor(() => expect(root()).toHaveClass('dark'));
const expectLight = () =>
  vi.waitFor(() => {
    expect(root()).toHaveClass('light');
    expect(root()).not.toHaveClass('dark');
  });

beforeEach(() => {
  darkModeOnServer = true;
  osPrefersDark = false;
  osListeners.clear();
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return query === '(prefers-color-scheme: dark)' && osPrefersDark;
      },
      media: query,
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
        if (query === '(prefers-color-scheme: dark)') osListeners.add(listener);
      },
      removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => osListeners.delete(listener),
    }) as unknown as MediaQueryList;
  server.use(
    http.get(FLAGS, () => HttpResponse.json(flags())),
    http.patch(FLAGS, async ({ request }) => {
      const body = (await request.json()) as { flags: { dark_mode: { enabled: boolean } } };
      darkModeOnServer = body.flags.dark_mode.enabled;
      return HttpResponse.json(flags());
    }),
  );
});

afterEach(() => {
  localStorage.clear();
  root().className = '';
});

describe('Theme', () => {
  it('has no theme button of its own in the header', () => {
    open();

    expect(screen.queryByRole('button', { name: /switch to (dark|light) mode/i })).not.toBeInTheDocument();
  });

  it('is light for someone who has never chosen, even on a dark system', async () => {
    osPrefersDark = true;
    const { user } = open();

    await expectLight();
    await openMenu(user);
    expect(await screen.findByRole('menuitem', { name: 'Theme Light' })).toBeInTheDocument();
  });

  it('shows the chosen theme beside the label and checks it in the submenu', async () => {
    const { user } = open();

    await choose(user, 'Dark');
    await expectDark();
    const themes = await openThemes(user);

    expect(screen.getByRole('menuitem', { name: 'Theme Dark' })).toBeInTheDocument();
    expect(themes.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
    expect(themes.getByRole('menuitemradio', { name: 'Light' })).not.toBeChecked();
  });

  it('switches to light', async () => {
    localStorage.setItem(PREFERENCE, 'dark');
    const { user } = open();

    await choose(user, 'Light');

    await expectLight();
    expect(localStorage.getItem(PREFERENCE)).toBe('light');
  });

  it('follows the system, also when the system changes', async () => {
    const { user } = open();

    await choose(user, 'System');
    await expectLight();
    changeOsTheme(true);
    await expectDark();
    changeOsTheme(false);
    await expectLight();
    expect(localStorage.getItem(PREFERENCE)).toBe('system');
  });

  it('works from the keyboard', async () => {
    const { user } = open();

    screen.getByRole('button', { name: /^Account menu/ }).focus();
    await user.keyboard('{Enter}');
    const theme = await screen.findByRole('menuitem', { name: /^Theme/ });
    await vi.waitFor(() => expect(theme).toHaveFocus());
    await user.keyboard('{ArrowRight}');
    await vi.waitFor(() => expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveFocus());
    await user.keyboard('{ArrowDown}{Enter}');

    await expectDark();
  });

  it('has no WCAG violations with the submenu open', async () => {
    const { user } = open();

    await openThemes(user);

    expect(await findWcagViolations(document.body)).toEqual([]);
  });

  it('restores the saved theme after a reload', async () => {
    const first = open();
    await choose(first.user, 'Dark');
    first.unmount();
    root().className = '';

    open();

    await expectDark();
  });

  it.each(['dark', 'system'])('is light and has no theme menu when the flag is off and %s is saved', async (saved) => {
    darkModeOnServer = false;
    osPrefersDark = true;
    localStorage.setItem(PREFERENCE, saved);
    const { user } = open();

    await expectLight();
    await openMenu(user);

    await screen.findByRole('menuitem', { name: 'Sign out' });
    await vi.waitFor(() => expect(themeItem()).not.toBeInTheDocument());
    changeOsTheme(false);
    changeOsTheme(true);
    await expectLight();
    expect(localStorage.getItem(PREFERENCE)).toBe(saved);
  });

  it('turns light when the flag is switched off, and restores the choice when it is back on', async () => {
    localStorage.setItem(PREFERENCE, 'dark');
    const { user } = open();
    await expectDark();

    await user.click(screen.getByRole('button', { name: 'Flip dark mode flag' }));
    await expectLight();
    await openMenu(user);
    expect(themeItem()).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Flip dark mode flag' }));
    await expectDark();
    await openMenu(user);
    expect(await screen.findByRole('menuitem', { name: 'Theme Dark' })).toBeInTheDocument();
  });

  it('stays light after a reload with the flag off, before the server answers', async () => {
    darkModeOnServer = false;
    localStorage.setItem(PREFERENCE, 'dark');
    const first = open();
    await expectLight();
    first.unmount();
    root().className = '';
    server.use(http.get(FLAGS, () => new Promise<never>(() => {})));

    open();

    expect(root()).toHaveClass('light');
  });

  it('offers no theme command in search when the flag is off', async () => {
    darkModeOnServer = false;
    const { user } = open();
    await openMenu(user);
    await vi.waitFor(() => expect(themeItem()).not.toBeInTheDocument());
    await user.keyboard('{Escape}');

    await user.keyboard('{Control>}k{/Control}');

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText(/Toggle (Light|Dark) Mode/)).not.toBeInTheDocument();
  });
});

/** public/theme-init.js runs before the page is painted, so that a dark page never flashes white */
describe('Theme before the app has loaded', () => {
  const run = () => new Function(readFileSync('public/theme-init.js', 'utf8'))();
  const flag = (enabled: boolean) =>
    localStorage.setItem('feature-flags', JSON.stringify({ flags: { dark_mode: { enabled } } }));

  it.each([
    { saved: 'dark', os: false, enabled: true, expected: 'dark' },
    { saved: 'system', os: true, enabled: true, expected: 'dark' },
    { saved: 'system', os: false, enabled: true, expected: 'light' },
    { saved: null, os: true, enabled: true, expected: 'light' },
    { saved: 'dark', os: true, enabled: false, expected: 'light' },
  ])('is $expected for saved $saved, dark system $os, flag $enabled', ({ saved, os, enabled, expected }) => {
    osPrefersDark = os;
    if (saved) localStorage.setItem(PREFERENCE, saved);
    flag(enabled);

    run();

    expect(root()).toHaveClass(expected);
  });

  it('is loaded by the page before the app', () => {
    const html = readFileSync('index.html', 'utf8');

    expect(html).toContain('<script src="/theme-init.js"></script>\n  </head>');
  });
});
