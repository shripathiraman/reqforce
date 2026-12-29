import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { JiraPage } from '@/pages/admin/jira/JiraPage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const project = {
  id: 'p-1',
  projectKey: 'TES',
  projectName: 'Test Project',
  pollingEnabled: true,
  createdAt: '2026-12-01T00:00:00',
};

const config = {
  ...project,
  allowedIssueTypes: [],
  triggerStatuses: [],
  syncMode: 'manual',
  fieldsToExtract: [{ id: 'description', role: 'primary' }],
  conditions: [],
};

const preview = {
  xml: '<ticket><key>TES-7</key></ticket>',
  systemPrompt: 'You are a requirement parser.',
  sampleTicketKey: 'TES-7',
  fieldBreakdown: { primary: ['description'], context: [], excluded: [] },
  emptyFields: [],
};

beforeEach(() => {
  server.use(
    http.get(`${API}/jira/projects`, () => HttpResponse.json([project])),
    http.get(`${API}/jira/webhooks`, () => HttpResponse.json([])),
    http.get(`${API}/jira/projects/TES/config`, () => HttpResponse.json(config)),
    http.get(`${API}/jira/projects/TES/members`, () => HttpResponse.json([])),
    http.get(`${API}/jira/projects/TES/meta`, () =>
      HttpResponse.json({ projectKey: 'TES', issueTypes: [], statuses: [], fields: [] }),
    ),
    http.post(`${API}/jira/projects/TES/prompt-preview`, () => HttpResponse.json(preview)),
    http.get(`${API}/settings/jira`, () => HttpResponse.json({ isConfigured: false })),
    http.get(`${API}/settings/llm`, () =>
      HttpResponse.json({ primary: { provider: 'openai' }, fallback: { provider: 'groq' } }),
    ),
    http.get(`${API}/projects/p-1/scoring-config`, () => HttpResponse.json({}, { status: 404 })),
    http.get(`${API}/templates`, () => HttpResponse.json([])),
    http.get(`${API}/users`, () => HttpResponse.json({ data: [], pagination: { total: 0 } })),
  );
});

async function openDrawer(button: 'RULES' | 'SCORING') {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <JiraPage />
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  await user.click(await screen.findByRole('button', { name: button }));
  return { user, drawer: within(await screen.findByRole('dialog')) };
}

describe('Jira admin page', () => {
  it('lists every tester that can be added, beyond the first page of users', async () => {
    // The API allows at most 100 users in a page and refuses more.
    const testers = Array.from({ length: 101 }, (_, i) => ({
      id: `u-${i + 1}`,
      name: `Tester ${i + 1}`,
      email: `tester${i + 1}@example.com`,
      role: 'qa_tester',
    }));
    server.use(
      http.get(`${API}/users`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        const page = Number(query.get('page'));
        const pageSize = Number(query.get('pageSize'));
        if (pageSize > 100) return HttpResponse.json({ statusCode: 422 }, { status: 422 });
        return HttpResponse.json({
          data: testers.slice((page - 1) * pageSize, page * pageSize),
          pagination: { page, pageSize, total: testers.length },
        });
      }),
    );
    const { user, drawer } = await openDrawer('RULES');

    await user.click(drawer.getByRole('tab', { name: 'Team Access' }));

    expect(await drawer.findByText('Tester 1')).toBeInTheDocument();
    expect(drawer.getByText('Tester 101')).toBeInTheDocument();
  });

  it('does not claim that there are no testers when users cannot be loaded', async () => {
    server.use(http.get(`${API}/users`, () => HttpResponse.json({}, { status: 500 })));
    const { user, drawer } = await openDrawer('RULES');

    await user.click(drawer.getByRole('tab', { name: 'Team Access' }));

    expect(await drawer.findByRole('alert')).toHaveTextContent('Could not load users');
    expect(drawer.queryByText(/accounts exist yet/)).not.toBeInTheDocument();
  });

  it('shows the prompt preview for the sample ticket', async () => {
    const { user, drawer } = await openDrawer('RULES');

    await user.click(drawer.getByRole('tab', { name: 'Preview Prompt' }));

    expect(await drawer.findByText(preview.xml)).toBeInTheDocument();
    expect(drawer.getByText('TES-7')).toBeInTheDocument();
  });

  it('keeps the drawer open when the preview cannot be shown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.use(
      http.post(`${API}/jira/projects/TES/prompt-preview`, () =>
        HttpResponse.json({ projectKey: 'TES', prompt: '', preview: true }),
      ),
    );
    const { user, drawer } = await openDrawer('RULES');

    await user.click(drawer.getByRole('tab', { name: 'Preview Prompt' }));

    expect(await drawer.findByText('Something went wrong')).toBeInTheDocument();
    await user.click(drawer.getByRole('tab', { name: 'Sync Rules' }));
    expect(await drawer.findByText('1. Monitored Issue Types')).toBeInTheDocument();
  });

  it('shows every condition of a multi-condition rule and lets it be switched off', async () => {
    server.use(
      http.get(`${API}/templates`, () =>
        HttpResponse.json([
          {
            id: 't-1',
            name: 'Chained',
            description: '',
            tier: 'standard',
            rules: [
              {
                id: 'r-1',
                name: 'Clear login story',
                enabled: true,
                points: 1,
                logicJoin: 'OR',
                conditions: [
                  { field: 'title', operator: 'startsWith', value: 'As a' },
                  { field: 'constraints', operator: 'isNotEmpty', value: '' },
                ],
              },
            ],
          },
        ]),
      ),
    );
    const { user, drawer } = await openDrawer('SCORING');

    await user.click(await drawer.findByRole('button', { name: /Chained/ }));

    expect(drawer.getByText(/^IF/)).toHaveTextContent(
      'IF Title starts with "As a" OR Constraints is not empty',
    );
    const toggle = drawer.getByRole('switch', { name: 'Clear login story' });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
  });

  it('names every advanced scoring control', async () => {
    const { user, drawer } = await openDrawer('SCORING');

    await user.click(await drawer.findByRole('button', { name: 'Advanced' }));

    for (const name of ['Blocker (0–9)', 'Refinement (0–9)', 'Rule Engine Weight', 'Confidence Threshold']) {
      expect(await drawer.findByRole('slider', { name })).toBeInTheDocument();
    }
    expect(drawer.getByRole('combobox', { name: 'Model' })).toBeInTheDocument();
    expect(drawer.getByRole('spinbutton', { name: 'Max Tokens' })).toBeInTheDocument();
  });

  it.each([
    ['RULES', 'tab', 'Sync Rules'],
    ['RULES', 'tab', 'Team Access'],
    ['RULES', 'tab', 'Preview Prompt'],
    ['SCORING', 'button', 'Scoring Rules'],
    ['SCORING', 'button', 'Advanced'],
  ] as const)('%s drawer, %s %s: no WCAG 2.2 AA violations', async (button, role, tab) => {
    const { user, drawer } = await openDrawer(button);

    await user.click(await drawer.findByRole(role, { name: tab }));
    await waitFor(() => expect(drawer.queryByText(/^(Loading|Fetching)/)).not.toBeInTheDocument());

    expect(await findWcagViolations(screen.getByRole('dialog'))).toEqual([]);
  });
});
