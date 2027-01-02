import { http, HttpResponse } from 'msw';
import { render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'sonner';
import { MemoryRouter } from 'react-router-dom';
import { useJiraTickets } from '@/hooks/useJira';
import { useResyncSelectedTickets } from '@/hooks/useJiraMutations';
import { JiraTicketsPage } from '@/pages/workspace/jira-tickets/JiraTicketsPage';
import { TicketDetailDrawer } from '@/pages/workspace/jira-tickets/TicketDetailDrawer';
import { AuthProvider } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import type { JiraTicket, RequirementEvaluation } from '@/types/jira.types';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const ticket: JiraTicket = {
  id: 't1',
  jiraKey: 'DM-1',
  summary: 'Log in',
  projectKey: 'DM',
  status: 'needs_fix',
  priority: 'High',
  fetchedAt: '2026-12-30T08:00:00Z',
  updatedAt: '2026-12-30T08:00:00Z',
  lastError: 'The AI call failed. Groq refused the API key.',
};

function openDrawer(changes: Partial<JiraTicket> = {}) {
  const Wrapper = createWrapper();
  render(
    <Wrapper>
      <MemoryRouter>
        <Toaster />
        <AuthProvider>
          <TicketDetailDrawer
            ticket={{ ...ticket, ...changes }}
            open
            onClose={() => {}}
            tickets={[]}
            onNavigate={() => {}}
            onQueue={() => {}}
          />
        </AuthProvider>
      </MemoryRouter>
    </Wrapper>,
  );
}

describe('a ticket that was processed', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says why the processing stopped', async () => {
    openDrawer();

    const note = await screen.findByRole('note', { name: 'Why processing stopped' });

    expect(note).toHaveTextContent('Groq refused the API key');
    expect(await findWcagViolations(note)).toEqual([]);
  });

  it('shows no reason when nothing went wrong', async () => {
    openDrawer({ status: 'generated', lastError: null });

    expect(await screen.findByText('DM-1')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it.each(['new', 'updated'] as const)(
    'offers no test generation for a ticket that nobody read yet (%s)',
    async (status) => {
      openDrawer({ status, lastError: null });

      expect(await screen.findByText('DM-1')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Generate Test Cases' })).not.toBeInTheDocument();
    },
  );

  it('shows the message of the API when scoring fails', async () => {
    server.use(
      http.post(`${API}/requirement-scoring/t1/score`, () =>
        HttpResponse.json({ message: 'You have reached your daily limit' }, { status: 429 }),
      ),
    );
    openDrawer();

    await userEvent.click(await screen.findByRole('tab', { name: /Requirement/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Score' }));

    expect(await screen.findByText('You have reached your daily limit')).toBeInTheDocument();
  });

  it('refreshes the list until the worker is done', async () => {
    const statuses = ['parsing', 'generating', 'generated'];
    let requests = 0;
    server.use(
      http.get(`${API}/jira/tickets`, () => {
        const status = statuses[Math.min(requests++, 2)];
        return HttpResponse.json({ data: [{ ...ticket, status }], pagination: { total: 1 } });
      }),
    );

    const { result } = renderHook(() => useJiraTickets({ page: 1 }), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data?.data?.[0].status).toBe('generated'), {
      timeout: 10_000,
    });
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    expect(requests).toBe(3);
  }, 20_000);

  it('does not call it a review request when a click runs the AI again', async () => {
    server.use(
      http.get(`${API}/jira/tickets`, () =>
        HttpResponse.json({
          data: [
            { ...ticket, status: 'review_required', requirementScore: 6, requirementScorePct: 67 },
          ],
          pagination: { total: 1 },
        }),
      ),
    );
    // jsdom has no matchMedia. This is a desktop screen.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <MemoryRouter>
          <AuthProvider>
            <FeatureFlagsProvider>
              <JiraTicketsPage />
            </FeatureFlagsProvider>
          </AuthProvider>
        </MemoryRouter>
      </Wrapper>,
    );

    expect(await screen.findByRole('button', { name: 'Process Again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request Review' })).not.toBeInTheDocument();
  });

  it.each([
    [{ synced: 1, errors: [] }, 'Updated 1 ticket(s) from Jira'],
    [{ synced: 0, errors: [] }, 'Nothing changed in Jira for these tickets'],
    [
      { synced: 0, errors: [{ projectKey: 'DM', error: 'Jira did not return DM-2.' }] },
      'Re-sync problem in DM: Jira did not return DM-2.',
    ],
  ])('tells the result of a re-sync: %o', async (answer, message) => {
    server.use(http.post(`${API}/jira/projects/resync`, () => HttpResponse.json(answer)));
    render(<Toaster />);
    const { result } = renderHook(() => useResyncSelectedTickets(), { wrapper: createWrapper() });

    result.current.mutate(['t1']);

    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});

describe('the checks of a scored ticket', () => {
  const dimension = { score: 0, max: 0, notes: '' };
  const evaluation: RequirementEvaluation = {
    totalScore: 8,
    totalPct: 89,
    breakdown: {
      title: dimension,
      businessValue: dimension,
      acceptanceCriteria: dimension,
      clarityConstraints: dimension,
    },
    checks: [
      { name: 'The title is clear', met: true, mustHave: false },
      { name: 'Names the refund limit', met: false, mustHave: true },
    ],
    improvements: [],
    revisedStoryProposal: '',
    autoGenerateTriggered: false,
    hitlRequired: true,
    hitlReason: 'Must have, but not met: Names the refund limit',
  };

  const open = async (changes: Partial<RequirementEvaluation> = {}) => {
    openDrawer({
      lastError: null,
      requirementScore: 8,
      requirementScorePct: 89,
      requirementScoreLabel: 'Ready',
      requirementEvaluation: { ...evaluation, ...changes },
    });
    await userEvent.click(await screen.findByRole('tab', { name: /Requirement/ }));
  };

  it('shows which checks the ticket meets and misses', async () => {
    await open();

    const checks = await screen.findByRole('region', { name: '1 of 2 checks met' });
    const [missed, met] = within(checks).getAllByRole('listitem');
    expect(missed).toHaveTextContent('Not met: Names the refund limit');
    expect(missed).toHaveTextContent('Must have');
    expect(met).toHaveTextContent('Met: The title is clear');
    expect(met).not.toHaveTextContent('Must have');
    expect(await findWcagViolations(checks)).toEqual([]);
  });

  it.each([
    [8, /automatically for this score/],
    [9, /automatically from a score of 9/],
  ])('tells what the company limit of %s means for a score of 8', async (readyFrom, text) => {
    server.use(
      http.get(`${API}/quality-rules`, () =>
        HttpResponse.json({ limits: { rejectedUpTo: 3, readyFrom } }),
      ),
    );
    await open({ hitlRequired: false });

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('does not promise test cases for a ticket that a person must review', async () => {
    await open();

    expect(await screen.findByText(/A person reviews this ticket first/)).toBeInTheDocument();
    expect(screen.queryByText(/written automatically/)).not.toBeInTheDocument();
  });

  it('keeps the breakdown of a score from before there were checks', async () => {
    await open({ checks: undefined, hitlRequired: false, autoGenerateTriggered: true });

    expect(await screen.findByText('Score Breakdown')).toBeInTheDocument();
  });
});
