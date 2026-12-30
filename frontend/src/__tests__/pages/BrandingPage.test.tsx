import { focusManager } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { BrandMark } from '@/components/shared/BrandMark';
import { BrandingPage } from '@/pages/admin/branding/BrandingPage';
import { BrandingProvider, useBranding } from '@/providers/BrandingProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const URL = 'http://localhost:3000/api/v1/settings/branding';
const QYNTRA = {
  appName: 'Qyntra',
  tagline: 'Engineering Quality with Intelligence.',
  primaryColor: '#7c3aed',
  logo: null,
};
let stored: Record<string, unknown>;

/** The first bytes of a PNG file. They hold its size in pixels. */
function png(width: number, height: number, bytes = 100) {
  const data = new Uint8Array(bytes);
  data.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(data.buffer).setUint32(16, width);
  new DataView(data.buffer).setUint32(20, height);
  return new File([data], 'icon.png', { type: 'image/png' });
}

function Header() {
  const { appName } = useBranding();
  return (
    <header>
      <BrandMark />
      {appName}
    </header>
  );
}

async function renderPage() {
  const view = render(
    <MemoryRouter>
      <BrandingProvider>
        <Header />
        <BrandingPage />
      </BrandingProvider>
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  await screen.findByLabelText('App name');
  return { ...view, user: userEvent.setup({ applyAccept: false }) };
}

const save = () => screen.getByRole('button', { name: 'Save' });
const primary = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();

beforeEach(() => {
  stored = { ...QYNTRA };
  server.use(
    http.get(URL, () => HttpResponse.json(stored)),
    http.put(URL, async ({ request }) => {
      stored = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(stored);
    }),
  );
});

afterEach(() => localStorage.clear());

describe('BrandingPage', () => {
  it('changes the name, colour and browser tab for the whole app after Save', async () => {
    const { user } = await renderPage();

    await user.clear(screen.getByLabelText('App name'));
    await user.type(screen.getByLabelText('App name'), 'Acme QA');
    await user.clear(screen.getByLabelText('Colour code'));
    await user.type(screen.getByLabelText('Colour code'), '#0B5D7A');
    expect(screen.getByRole('banner')).toHaveTextContent('Qyntra');

    await user.click(save());

    await waitFor(() => expect(screen.getByRole('banner')).toHaveTextContent('Acme QA'));
    expect(stored).toMatchObject({ appName: 'Acme QA', primaryColor: '#0b5d7a' });
    expect(document.title).toBe('Acme QA');
    // #0b5d7a in the notation that the Tailwind tokens use
    expect(primary()).toBe('195.7 83.5% 26.1%');
    expect(save()).toBeDisabled();
  });

  it('shows the changes in the preview before Save', async () => {
    const { user } = await renderPage();

    await user.clear(screen.getByLabelText('App name'));
    await user.type(screen.getByLabelText('App name'), 'Acme QA');

    expect(screen.getByRole('figure', { name: 'Light theme' })).toHaveTextContent('Acme QA');
    expect(screen.getByRole('figure', { name: 'Dark theme' })).toHaveTextContent('Acme QA');
  });

  it('blocks a colour that is too light and offers one that works', async () => {
    const { user } = await renderPage();
    const code = screen.getByLabelText('Colour code');

    await user.clear(code);
    await user.type(code, '#ffff00');

    expect(await screen.findByText(/too light to read/)).toBeInTheDocument();
    expect(code).toBeInvalid();
    expect(save()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /^Use #/ }));

    expect(code).toBeValid();
    expect(save()).toBeEnabled();
  });

  it('keeps what another admin saved in the meantime', async () => {
    const { user } = await renderPage();
    await user.clear(screen.getByLabelText('App name'));
    await user.type(screen.getByLabelText('App name'), 'Mine');

    stored = { ...stored, appName: 'Theirs', tagline: 'Their tagline' };
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(() =>
      expect(screen.getByLabelText('Tagline (optional)')).toHaveValue('Their tagline'),
    );
    expect(screen.getByLabelText('App name')).toHaveValue('Mine');
    await user.click(save());

    await waitFor(() =>
      expect(stored).toMatchObject({ appName: 'Mine', tagline: 'Their tagline' }),
    );
    act(() => focusManager.setFocused(undefined));
  });

  it('uses an uploaded icon', async () => {
    const { user } = await renderPage();

    await user.upload(screen.getByLabelText('Icon'), png(256, 256));
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(within(screen.getByRole('banner')).getByRole('presentation')).toHaveAttribute(
        'src',
        expect.stringMatching(/^data:image\/png;base64,/),
      ),
    );
    expect(document.querySelector('link[rel="icon"]')).toHaveAttribute(
      'href',
      expect.stringMatching(/^data:image\/png/),
    );
  });

  it.each([
    ['a file that is not a PNG', new File(['<svg/>'], 'a.svg'), 'The icon must be a PNG file.'],
    [
      'a picture that is not square',
      png(200, 100),
      'The icon must be square. This one is 200 × 100 pixels.',
    ],
    ['a picture that is too small', png(32, 32), 'The icon must be 64 to 1024 pixels wide.'],
    [
      'a file that is too big',
      png(256, 256, 200 * 1024 + 1),
      'The icon must be 200 KB or smaller.',
    ],
  ])('refuses %s', async (_case, file, message) => {
    const { user } = await renderPage();

    await user.upload(screen.getByLabelText('Icon'), file);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it('goes back to the Qyntra look', async () => {
    stored = { ...QYNTRA, appName: 'Acme QA', primaryColor: '#0b5d7a' };
    const { user } = await renderPage();

    await user.click(screen.getByRole('button', { name: 'Use the Qyntra look' }));
    await user.click(save());

    await waitFor(() => expect(stored).toEqual(QYNTRA));
  });

  it('does not offer to overwrite the look when it cannot be loaded', async () => {
    server.use(http.get(URL, () => new HttpResponse(null, { status: 500 })));
    render(
      <MemoryRouter>
        <BrandingProvider>
          <BrandingPage />
        </BrandingProvider>
      </MemoryRouter>,
      { wrapper: createWrapper() },
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('The branding could not be loaded');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('has no WCAG 2.2 AA violations', async () => {
    const { container } = await renderPage();
    expect(await findWcagViolations(container)).toEqual([]);
  });
});
