import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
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

const polling = { intervalMinutes: 15, lastRunAt: null, errors: [] };

beforeEach(() => {
  server.use(
    http.get(`${API}/jira/projects`, () => HttpResponse.json([project])),
    http.get(`${API}/jira/polling`, () => HttpResponse.json(polling)),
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

function renderPage() {
  render(
    <MemoryRouter>
      <JiraPage />
      <Toaster />
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  return userEvent.setup();
}

async function openDrawer(button: 'RULES' | 'SCORING') {
  const user = renderPage();
  await user.click(await screen.findByRole('button', { name: button }));
  return { user, drawer: within(await screen.findByRole('dialog')) };
}

describe('Jira admin page', () => {
  it('claims no protection that does not exist', async () => {
    render(
      <MemoryRouter>
        <JiraPage />
      </MemoryRouter>,
      { wrapper: createWrapper() },
    );
    expect(await screen.findByText('Test Project')).toBeInTheDocument();
    expect(screen.queryByText(/PII scrubbing|read-only API key/i)).not.toBeInTheDocument();
  });

  it('changes how often Jira is polled', async () => {
    let saved = polling;
    server.use(
      http.get(`${API}/jira/polling`, () => HttpResponse.json(saved)),
      http.put(`${API}/jira/polling`, async ({ request }) => {
        saved = { ...polling, ...((await request.json()) as { intervalMinutes: number }) };
        return HttpResponse.json(saved);
      }),
    );
    const user = renderPage();
    expect(await screen.findByText('Every 15 minutes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit polling frequency' }));
    const select = screen.getByRole('combobox', { name: 'Polling frequency' });
    expect(select).toHaveFocus();
    await user.selectOptions(select, 'Every 5 minutes');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Every 5 minutes')).toBeInTheDocument();
    expect(saved.intervalMinutes).toBe(5);
    expect(screen.getByRole('button', { name: 'Edit polling frequency' })).toHaveFocus();
  });

  it('shows what failed in the last automatic check', async () => {
    server.use(
      http.get(`${API}/jira/polling`, () =>
        HttpResponse.json({
          intervalMinutes: 0,
          lastRunAt: '2026-12-29T10:00:00+00:00',
          errors: [{ projectKey: 'DM', error: 'Jira refused the ticket search (HTTP 401)' }],
        }),
      ),
    );
    renderPage();

    expect(await screen.findByText('Off')).toBeInTheDocument();
    expect(screen.getByText('DM: Jira refused the ticket search (HTTP 401)')).toBeInTheDocument();
  });

  it('says why a sync was refused', async () => {
    const message = 'No Jira workspace credentials configured.';
    server.use(
      http.post(`${API}/jira/projects/sync`, () => HttpResponse.json({ message }, { status: 400 })),
    );
    const user = renderPage();

    await user.click(screen.getByRole('button', { name: 'Sync All' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('has no WCAG 2.2 AA violations, also while adding a project and editing the frequency', async () => {
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit polling frequency' }));
    await user.click(screen.getByRole('button', { name: 'Add Project' }));
    await screen.findByRole('button', { name: 'Stop monitoring Test Project' });

    expect(await findWcagViolations(document.body)).toEqual([]);
  });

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

  describe('scoring of a project that has a config', () => {
    const rule = {
      id: 'r1',
      name: 'Has criteria',
      enabled: true,
      points: 4,
      condition: { field: 'acceptanceCriteria', operator: 'isNotEmpty', value: '' },
    };
    const template = {
      id: 't-1',
      name: 'Standard',
      description: '',
      isBuiltin: true,
      industry: 'generic',
      tier: 'standard',
      rules: [rule],
    };
    const scoring = {
      templateId: 't-1',
      ruleOverrides: null,
      thresholdBlocker: 4,
      thresholdRefinement: 8,
      ruleEngineWeight: 0.5,
      llmModel: null,
      llmMaxTokens: 1500,
      llmConfidenceThreshold: 70,
    };

    beforeEach(() => {
      server.use(
        http.get(`${API}/templates`, () =>
          HttpResponse.json([
            template,
            { ...template, id: 't-2', name: 'Clinical', industry: 'healthcare', tier: 'premium' },
          ]),
        ),
        http.get(`${API}/projects/p-1/scoring-config`, () => HttpResponse.json(scoring)),
      );
    });

    it('tries out the rules as they are on the page', async () => {
      let sent: unknown;
      server.use(
        http.post(`${API}/projects/p-1/scoring-config/test`, async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json([
            {
              ticketKey: 'TES-1',
              summary: 'Log in',
              currentScore: 6,
              proposedScore: 0,
              delta: -6,
              firedRules: [],
            },
          ]);
        }),
      );
      const { user, drawer } = await openDrawer('SCORING');

      await user.click(await drawer.findByRole('switch', { name: 'Has criteria' }));
      await user.click(drawer.getByRole('button', { name: 'Run Test' }));

      expect(await drawer.findByText('6 → 0')).toBeInTheDocument();
      expect(sent).toEqual({ rules: [{ ...rule, enabled: false }], limit: 10 });
      // The result belongs to the rules that were tested
      await user.click(drawer.getByRole('switch', { name: 'Has criteria' }));
      expect(drawer.queryByText('6 → 0')).not.toBeInTheDocument();
    });

    it('filters the templates and keeps the chosen one', async () => {
      const { user, drawer } = await openDrawer('SCORING');
      await drawer.findByRole('button', { name: /^Standard.*rules/ });

      await user.click(drawer.getByRole('button', { name: '★ Premium' }));

      expect(drawer.getByRole('button', { name: /^Clinical/ })).toBeInTheDocument();
      expect(drawer.queryByRole('button', { name: /^Standard.*rules/ })).not.toBeInTheDocument();
      expect(drawer.getByRole('switch', { name: 'Has criteria' })).toBeInTheDocument();
    });

    it('shows the restored values after a rollback', async () => {
      const version = { configId: 'c', configSnapshot: {}, changedBy: '', createdAt: '2026-12-30T08:00:00' };
      server.use(
        http.get(`${API}/projects/p-1/scoring-config/history`, () =>
          HttpResponse.json([
            { ...version, id: 'v-2', versionNumber: 2, changeSummary: 'Stricter', isCurrent: true },
            { ...version, id: 'v-1', versionNumber: 1, changeSummary: 'First', isCurrent: false },
          ]),
        ),
        http.post(`${API}/projects/p-1/scoring-config/rollback`, () =>
          HttpResponse.json({
            ...scoring,
            thresholdBlocker: 2,
            ruleOverrides: [{ ...rule, enabled: false }],
          }),
        ),
      );
      vi.stubGlobal('confirm', () => true);
      const { user, drawer } = await openDrawer('SCORING');
      await user.click(await drawer.findByRole('button', { name: 'History' }));
      expect(await drawer.findByText('v2')).toBeInTheDocument();

      await user.click(drawer.getByRole('button', { name: 'Restore' }));
      expect(await screen.findByText('Rolled back to version 1')).toBeInTheDocument();

      await user.click(drawer.getByRole('button', { name: 'Advanced' }));
      expect(drawer.getByRole('slider', { name: 'Blocker (0–9)' })).toHaveAttribute('aria-valuenow', '2');
      await user.click(drawer.getByRole('button', { name: 'Scoring Rules' }));
      expect(drawer.getByRole('switch', { name: 'Has criteria' })).not.toBeChecked();
      vi.unstubAllGlobals();
    });

    it('does not carry values over to another project', async () => {
      server.use(
        http.get(`${API}/jira/projects`, () =>
          HttpResponse.json([project, { ...project, id: 'p-2', projectKey: 'OPS' }]),
        ),
        http.get(`${API}/jira/projects/OPS/config`, () => HttpResponse.json(config)),
        http.get(`${API}/projects/p-2/scoring-config`, () => HttpResponse.json({}, { status: 404 })),
      );
      const user = renderPage();
      await user.click((await screen.findAllByRole('button', { name: 'SCORING' }))[0]);
      expect(await screen.findByRole('switch', { name: 'Has criteria' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await user.click((await screen.findAllByRole('button', { name: 'SCORING' }))[1]);

      const drawer = within(await screen.findByRole('dialog'));
      await drawer.findByRole('button', { name: /^Standard.*rules/ });
      expect(drawer.queryByRole('switch')).not.toBeInTheDocument();
      await user.click(drawer.getByRole('button', { name: 'Advanced' }));
      expect(drawer.getByRole('slider', { name: 'Blocker (0–9)' })).toHaveAttribute('aria-valuenow', '3');
    });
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
