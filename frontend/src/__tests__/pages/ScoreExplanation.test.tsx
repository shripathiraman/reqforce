import { http, HttpResponse } from 'msw';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TicketDetailDrawer } from '@/pages/workspace/jira-tickets/TicketDetailDrawer';
import { AuthProvider } from '@/providers/AuthProvider';
import type { JiraTicket } from '@/types/jira.types';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const part = { score: 1, max: 1, notes: '' };

function show(changes: Record<string, unknown> = {}) {
  server.use(
    http.get(`${API}/quality-rules`, () =>
      HttpResponse.json({ limits: { rejectedUpTo: 3, readyFrom: 8 } }),
    ),
  );
  localStorage.setItem('access_token', 'synthetic');
  localStorage.setItem('user', JSON.stringify({ id: 'u1', name: 'Ada', role: 'qa_lead' }));
  const ticket = {
    id: 't1',
    jiraKey: 'DM-1',
    summary: 'Pay',
    projectKey: 'DM',
    status: 'rejected',
    priority: 'High',
    fetchedAt: '2026-12-30T08:00:00Z',
    updatedAt: '2026-12-30T08:00:00Z',
    requirementScore: 3,
    requirementScorePct: 33,
    requirementEvaluation: {
      breakdown: { title: part, businessValue: part, acceptanceCriteria: part, clarityConstraints: part },
      improvements: [],
      revisedStoryProposal: '',
      rulesScore: 4,
      llmAdjustment: -1,
      llmAnalysis: 'No limit for retries.',
      ruleSet: 'Payments',
      checks: [
        { name: 'Audit trail', met: false, mustHave: false, needs: '"audit" in the acceptance criteria' },
        { name: 'Says who it is for', met: true, mustHave: false },
      ],
      ...changes,
    },
  } as unknown as JiraTicket;
  const Wrapper = createWrapper();
  render(
    <Wrapper>
      <MemoryRouter>
        <AuthProvider>
          <TicketDetailDrawer ticket={ticket} open onClose={() => {}} tickets={[]} onNavigate={() => {}} />
        </AuthProvider>
      </MemoryRouter>
    </Wrapper>,
  );
  return userEvent.click(screen.getByRole('tab', { name: /requirement/i }));
}

const explanation = () => screen.getByRole('region', { name: 'How the score was made' });

describe('The explanation of a score', () => {
  it('names the rules, the reason of the AI and the limits', async () => {
    await show();

    const region = explanation();
    expect(within(region).getByText('Payments')).toBeInTheDocument();
    expect(within(region).getByText('No limit for retries.')).toBeInTheDocument();
    expect(await within(region).findByText('Rejected up to 3, test cases from 8')).toBeInTheDocument();
    expect(await findWcagViolations(document.body)).toEqual([]);
  });

  it('says what a missed check needs', async () => {
    await show();

    expect(screen.getByText('Needs "audit" in the acceptance criteria')).toBeInTheDocument();
  });

  it('leaves out what an older score does not have', async () => {
    await show({ ruleSet: undefined, llmAnalysis: undefined });

    expect(within(explanation()).queryByText('Rules used')).not.toBeInTheDocument();
  });
});
