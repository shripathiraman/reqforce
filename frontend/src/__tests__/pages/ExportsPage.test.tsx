import { http, HttpResponse } from 'msw';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { ExportsPage } from '@/pages/workspace/exports/ExportsPage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const EXPORT = 'http://localhost:3000/api/v1/export';

const job = {
  id: 'e-1',
  userId: 'u-1',
  format: 'csv',
  status: 'completed',
  exportName: 'sprint-14',
  fileName: 'sprint-14.csv',
  testCaseCount: 12,
  createdAt: '2026-12-30T09:00:00Z',
};

let sent: Record<string, unknown>;

beforeEach(() => {
  sent = {};
  Element.prototype.scrollIntoView = vi.fn();
  const flag = (key: string) => ({ key, name: key, enabled: true, rollout: 100 });
  server.use(
    http.get('http://localhost:3000/api/v1/settings/feature-flags', () =>
      HttpResponse.json({
        flags: {
          advanced_filters: flag('advanced_filters'),
          export_templates: flag('export_templates'),
        },
      }),
    ),
    http.get(EXPORT, () =>
      HttpResponse.json({ data: [job], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
    ),
    http.get(`${EXPORT}/modules`, () => HttpResponse.json(['Login'])),
    http.get(`${EXPORT}/preview`, () =>
      HttpResponse.json({ records: 12, estimatedSize: '6 KB', estimatedTime: '1 sec' }),
    ),
    http.post(EXPORT, async ({ request }) => {
      sent = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(job, { status: 201 });
    }),
  );
});

function showPage() {
  return render(
    <AuthProvider>
      <FeatureFlagsProvider>
        <ExportsPage />
      </FeatureFlagsProvider>
    </AuthProvider>,
    { wrapper: createWrapper() },
  );
}

it('offers only formats that work', async () => {
  showPage();

  expect(await screen.findByRole('button', { name: /^CSV/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /^Zephyr/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^PDF/ })).not.toBeInTheDocument();
});

it('sends the fields that the person chose', async () => {
  showPage();

  await userEvent.click(await screen.findByRole('button', { name: 'Show export fields' }));
  await userEvent.click(screen.getByRole('checkbox', { name: 'Test Steps' }));
  await userEvent.click(screen.getByRole('button', { name: 'Export as CSV' }));

  await waitFor(() => expect(sent.format).toBe('csv'));
  expect(sent.config).toEqual({ includeSteps: false, includeMetadata: true, includeTags: true });
  // The API has no cost or history to put in a file
  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
});

it('exports a Gherkin feature file', async () => {
  showPage();

  await userEvent.click(await screen.findByRole('button', { name: /^Gherkin/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Export as GHERKIN' }));

  await waitFor(() => expect(sent.format).toBe('gherkin'));
});

it('has names for all controls', async () => {
  const { container } = showPage();

  await userEvent.click(await screen.findByRole('button', { name: 'Show export fields' }));
  await userEvent.click(screen.getByRole('button', { name: 'Expand filters' }));
  await screen.findByText('sprint-14');

  expect(screen.getByRole('textbox', { name: 'Export Name' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Jira Ticket' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Status' })).toBeInTheDocument();
  expect(await findWcagViolations(container)).toEqual([]);
});
