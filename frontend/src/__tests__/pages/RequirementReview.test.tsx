import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { HITLWorkbenchPage } from '@/pages/workspace/hitl/HITLWorkbenchPage';
import { TicketDetailDrawer } from '@/pages/workspace/jira-tickets/TicketDetailDrawer';
import { AuthProvider } from '@/providers/AuthProvider';
import type { HitlReview } from '@/types/hitl.types';
import type { JiraTicket } from '@/types/jira.types';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const ticket = {
  id: 't1',
  jiraKey: 'DM-1',
  summary: 'Log in',
  projectKey: 'DM',
  status: 'review_required',
  priority: 'High',
  fetchedAt: '2026-12-30T08:00:00Z',
  updatedAt: '2026-12-30T08:00:00Z',
  requirementScorePct: 67,
  requirementEvaluation: { hitlRequired: true, hitlReason: "The AI's confidence is 40%" },
} as unknown as JiraTicket;

const review: HitlReview = {
  id: 'r1',
  tenantId: 'x',
  jiraTicketId: 't1',
  initialScore: 67,
  requirementSnapshot: {
    ticketKey: 'DM-1',
    title: 'Log in',
    description: 'A tester logs in with a password.',
    acceptanceCriteria: ['Login works', 'Wrong password fails'],
    reason: 'The requirement scored 67%.',
    improvements: ['Name the roles'],
  },
  assignedTo: 'u1',
  status: 'pending',
  decision: null,
  decisionReason: null,
  decidedBy: null,
  decidedAt: null,
  expiresAt: '2026-12-31T08:00:00Z',
  createdAt: '2026-12-30T08:00:00Z',
  updatedAt: '2026-12-30T08:00:00Z',
};

function show(page: React.ReactNode, role = 'qa_lead') {
  localStorage.setItem('access_token', 'synthetic');
  localStorage.setItem('user', JSON.stringify({ id: 'u1', name: 'Ada', role }));
  const Wrapper = createWrapper();
  render(
    <Wrapper>
      <MemoryRouter>
        <AuthProvider>
          <Toaster />
          {page}
        </AuthProvider>
      </MemoryRouter>
    </Wrapper>,
  );
}

const drawer = (changes: Partial<JiraTicket> = {}) => (
  <TicketDetailDrawer
    ticket={{ ...ticket, ...changes }}
    open
    onClose={() => {}}
    tickets={[]}
    onNavigate={() => {}}
  />
);

/** Collects the bodies of the decisions that the page sends to `path`. */
function decisions(path: string): unknown[] {
  const sent: unknown[] = [];
  server.use(
    http.post(`${API}${path}`, async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json({});
    }),
  );
  return sent;
}

afterEach(() => localStorage.clear());

describe('a ticket that waits for a decision', () => {
  it('lets a lead approve it, and says what happens next', async () => {
    const sent = decisions('/jira/tickets/t1/review');
    show(drawer());

    const panel = await screen.findByRole('region', { name: 'Your decision is needed' });
    expect(panel).toHaveTextContent("The AI's confidence is 40%");
    expect(await findWcagViolations(panel)).toEqual([]);
    await userEvent.click(within(panel).getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText(/DM-1 approved.*test cases/i)).toBeInTheDocument();
    expect(sent).toEqual([{ decision: 'approved' }]);
  });

  it('asks what to change before it sends the request', async () => {
    const sent = decisions('/jira/tickets/t1/review');
    show(drawer());

    await userEvent.click(await screen.findByRole('button', { name: 'Request changes' }));

    const reason = screen.getByRole('textbox', { name: /Reason/ });
    expect(reason).toHaveFocus();
    expect(reason).toBeInvalid();
    expect(reason).toHaveAccessibleDescription(/Say what must change/);
    expect(sent).toEqual([]);

    await userEvent.type(reason, 'Name the roles');
    await userEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    await waitFor(() =>
      expect(sent).toEqual([{ decision: 'requested_changes', reason: 'Name the roles' }]),
    );
  });

  it('shows the message of the API when the decision came too late', async () => {
    server.use(
      http.post(`${API}/jira/tickets/t1/review`, () =>
        HttpResponse.json({ message: "You cannot review this ticket" }, { status: 400 }),
      ),
    );
    show(drawer());

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('You cannot review this ticket')).toBeInTheDocument();
  });

  it('tells a tester who decides', async () => {
    show(drawer(), 'qa_tester');

    expect(await screen.findByText(/A lead BA or an admin decides/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('asks for no decision in any other status', async () => {
    show(drawer({ status: 'generated' }));

    expect(await screen.findByText('DM-1')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your decision is needed' })).not.toBeInTheDocument();
  });
});

describe('the review queue', () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/hitl/tasks`, () => HttpResponse.json([review])),
      http.get(`${API}/hitl/stats`, () =>
        HttpResponse.json({ pending: 1, resolved: 0, expired: 0, avgResolutionHours: 0 }),
      ),
    );
  });

  it('shows what was scored and why a person is needed, and takes the decision', async () => {
    const sent = decisions('/hitl/tasks/r1/decide');
    show(<HITLWorkbenchPage />);

    const row = await screen.findByRole('button', { name: /DM-1.*Log in/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(row);

    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('The requirement scored 67%.')).toBeInTheDocument();
    expect(screen.getByText('Wrong password fails')).toBeInTheDocument();
    expect(screen.getByText('Name the roles')).toBeInTheDocument();
    expect(await findWcagViolations(document.body)).toEqual([]);

    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Too vague');
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(sent).toEqual([{ decision: 'rejected', reason: 'Too vague' }]));
  });

  it('can show a review that the old backend saved', async () => {
    server.use(
      http.get(`${API}/hitl/tasks`, () =>
        HttpResponse.json([
          { ...review, requirementSnapshot: { title: 'Old', acceptanceCriteria: 'As text' } },
        ]),
      ),
    );
    show(<HITLWorkbenchPage />);

    await userEvent.click(await screen.findByRole('button', { name: /Old/ }));

    expect(screen.getByText('As text')).toBeInTheDocument();
  });
});

describe('acceptance criteria after an edit', () => {
  it('shows the criteria that are scored, not the parser copy', async () => {
    show(
      drawer({
        acceptanceCriteria: ['The passkey opens the dashboard'],
        parsedFields: { acceptanceCriteria: ['Login works'] },
      } as Partial<JiraTicket>),
    );

    expect(await screen.findByText('The passkey opens the dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Login works')).not.toBeInTheDocument();
  });
});

describe('acceptance criteria in Gherkin', () => {
  const scenario = 'AC1. It works\nGiven a user\nWhen they sign in';
  const keywords = () => Array.from(document.querySelectorAll('strong')).map((k) => k.textContent);

  it('are formatted in the ticket drawer, without a number for a single one', async () => {
    show(drawer({ acceptanceCriteria: [scenario] }));

    expect(await screen.findByRole('heading', { name: 'AC1. It works' })).toBeInTheDocument();
    expect(keywords()).toEqual(['Given', 'When']);
    expect(await findWcagViolations(document.body)).toEqual([]);
  });

  it('are formatted in the proposal of the AI', async () => {
    show(
      drawer({
        requirementEvaluation: {
          improvements: [],
          breakdown: {},
          revisedStoryProposal: 'Acceptance Criteria:\n1. Given a user When they sign in Then it works',
        },
      } as unknown as Partial<JiraTicket>),
    );
    await userEvent.click(await screen.findByRole('tab', { name: /^Requirement/ }));
    await userEvent.click(screen.getByRole('button', { name: /AI-Revised Story Proposal/ }));

    expect(keywords()).toEqual(['Given', 'When', 'Then']);
  });

  it('are formatted in the review queue', async () => {
    server.use(
      http.get(`${API}/hitl/tasks`, () =>
        HttpResponse.json([
          { ...review, requirementSnapshot: { title: 'Log in', acceptanceCriteria: [scenario] } },
        ]),
      ),
    );
    show(<HITLWorkbenchPage />);

    await userEvent.click(await screen.findByRole('button', { name: /Log in/ }));

    expect(screen.getByRole('heading', { name: 'AC1. It works' })).toBeInTheDocument();
    expect(keywords()).toEqual(['Given', 'When']);
  });
});
