import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TicketDetailDrawer } from '@/pages/workspace/jira-tickets/TicketDetailDrawer';
import { AuthProvider } from '@/providers/AuthProvider';
import type { JiraTicket } from '@/types/jira.types';
import { findWcagViolations } from '../a11y/wcag';
import { createWrapper } from '../utils/testQueryWrapper';

const URL = 'https://langfuse.example.com/project/p1/traces/t-1';

const ticket = (evaluation: Record<string, unknown>) =>
  ({
    id: 't1',
    jiraKey: 'DM-1',
    summary: 'Log in',
    projectKey: 'DM',
    status: 'generated',
    priority: 'High',
    fetchedAt: '2026-12-30T08:00:00Z',
    updatedAt: '2026-12-30T08:00:00Z',
    requirementScore: 6,
    requirementScorePct: 67,
    requirementEvaluation: {
      breakdown: {
        title: { score: 1, max: 1, notes: '' },
        businessValue: { score: 1, max: 1, notes: '' },
        acceptanceCriteria: { score: 1, max: 1, notes: '' },
        clarityConstraints: { score: 1, max: 1, notes: '' },
      },
      improvements: [],
      revisedStoryProposal: '',
      langfuseTraceId: 't-1',
      ...evaluation,
    },
  }) as unknown as JiraTicket;

function show(role: string, evaluation: Record<string, unknown>) {
  localStorage.setItem('access_token', 'synthetic');
  localStorage.setItem('user', JSON.stringify({ id: 'u1', name: 'Ada', role }));
  const Wrapper = createWrapper();
  render(
    <Wrapper>
      <MemoryRouter>
        <AuthProvider>
          <TicketDetailDrawer
            ticket={ticket(evaluation)}
            open
            onClose={() => {}}
            tickets={[]}
            onNavigate={() => {}}
          />
        </AuthProvider>
      </MemoryRouter>
    </Wrapper>,
  );
}

const link = () => screen.queryByRole('link', { name: /view trace/i });

describe('View Trace', () => {
  it('opens the address that the server gives, for an admin', async () => {
    show('admin', { langfuseTraceUrl: URL });
    await userEvent.click(screen.getByRole('tab', { name: /requirement/i }));

    expect(link()).toHaveAttribute('href', URL);
    expect(link()).toHaveAttribute('target', '_blank');
    expect(await findWcagViolations(document.body)).toEqual([]);
  });

  it.each([
    ['qa_lead', { langfuseTraceUrl: URL }],
    ['qa_engineer', { langfuseTraceUrl: URL }],
    ['admin', {}],
  ])('is not there for %s with %o', async (role, evaluation) => {
    show(role, evaluation);
    await userEvent.click(screen.getByRole('tab', { name: /requirement/i }));

    expect(screen.getAllByRole('button', { name: /re-score/i })).not.toHaveLength(0);
    expect(link()).not.toBeInTheDocument();
    expect(screen.queryByText(/view trace/i)).not.toBeInTheDocument();
  });
});
