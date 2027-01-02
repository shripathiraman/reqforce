import { http, HttpResponse } from 'msw';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TicketDetailDrawer } from '@/pages/workspace/jira-tickets/TicketDetailDrawer';
import { AuthProvider } from '@/providers/AuthProvider';
import type { JiraTicket } from '@/types/jira.types';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const evaluation = {
  breakdown: {
    title: { score: 1, max: 1, notes: '' },
    businessValue: { score: 1, max: 1, notes: '' },
    acceptanceCriteria: { score: 1, max: 1, notes: '' },
    clarityConstraints: { score: 1, max: 1, notes: '' },
  },
  improvements: [],
  revisedStoryProposal: '',
};

const score = (outdatedBecause: string[]) => ({
  ticketId: 't1',
  requirementScore: 6,
  requirementScorePct: 67,
  requirementScoreLabel: 'Needs Improvement',
  requirementScoredAt: '2026-12-30T08:00:00Z',
  requirementEvaluation: evaluation,
  outdatedBecause,
});

const ticket = {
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
  requirementEvaluation: evaluation,
} as unknown as JiraTicket;

async function open(outdatedBecause: string[]) {
  server.use(
    http.get(`${API}/requirement-scoring/t1`, () => HttpResponse.json(score(outdatedBecause))),
  );
  localStorage.setItem('access_token', 'synthetic');
  localStorage.setItem('user', JSON.stringify({ id: 'u1', name: 'Ada', role: 'qa_lead' }));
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
  await userEvent.click(screen.getByRole('tab', { name: /requirement/i }));
}

describe('A score that is out of date', () => {
  it.each([
    [['rules'], 'the quality rules have changed'],
    [['ticket'], 'the ticket has changed'],
    [['rules', 'ticket'], 'the quality rules and the ticket have changed'],
  ])('says so when %j', async (reasons, words) => {
    await open(reasons);

    expect(await screen.findByRole('status', { name: 'Score out of date' })).toHaveTextContent(words);
    expect(await findWcagViolations(document.body)).toEqual([]);
  });

  it('is scored again from the note, which then goes', async () => {
    server.use(http.post(`${API}/requirement-scoring/t1/score`, () => HttpResponse.json(score([]))));
    await open(['rules']);
    const note = await screen.findByRole('status', { name: 'Score out of date' });
    server.use(http.get(`${API}/requirement-scoring/t1`, () => HttpResponse.json(score([]))));

    await userEvent.click(screen.getByRole('button', { name: 'Score again' }));

    await waitFor(() => expect(note).not.toBeInTheDocument());
  });
});
