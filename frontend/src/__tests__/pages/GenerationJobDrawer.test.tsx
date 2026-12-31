import { http, HttpResponse } from 'msw';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GenerationJobDrawer } from '@/components/generation/GenerationJobDrawer';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const job = {
  id: 'j1',
  ticketId: 't1',
  ticketKey: 'DM-1',
  ticketSummary: 'Log in',
  userId: 'u1',
  status: 'completed',
  progress: { stage: 'completed', progress: 100, testCasesGenerated: 4 },
  errorMessage: null,
  retryCount: 0,
  createdAt: '2026-12-30T08:00:00Z',
  updatedAt: '2026-12-30T08:01:00Z',
};

async function openDrawer(changes: object) {
  server.use(
    http.get('http://localhost:3000/api/v1/generation/queue/j1', () =>
      HttpResponse.json({ ...job, ...changes }),
    ),
  );
  const Wrapper = createWrapper();
  render(
    <Wrapper>
      <MemoryRouter>
        <GenerationJobDrawer jobId="j1" onClose={() => {}} onRetry={() => {}} onCancel={() => {}} />
      </MemoryRouter>
    </Wrapper>,
  );
  await screen.findByRole('heading', { name: 'Job Info' });
}

describe('the details of a generation job', () => {
  it('names the acceptance criteria that no test case covers', async () => {
    await openDrawer({
      progress: {
        ...job.progress,
        coverageSummary: {
          acceptanceCriteriaMapping: { 'Login works': ['A test'] },
          uncovered: ['Lock after 5 tries'],
        },
      },
    });

    expect(screen.getByRole('heading', { name: 'Not covered' })).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent('Lock after 5 tries');
    expect(await findWcagViolations(screen.getByRole('dialog'))).toEqual([]);
  });

  it('formats an uncovered criterion written in Gherkin', async () => {
    await openDrawer({
      progress: {
        ...job.progress,
        coverageSummary: { uncovered: ['AC2. Locked\nGiven five tries'] },
      },
    });

    expect(screen.getByRole('heading', { name: 'AC2. Locked' })).toBeInTheDocument();
    expect(screen.getByText('Given').tagName).toBe('STRONG');
  });

  it('says why a queued job waits', async () => {
    await openDrawer({
      status: 'queued',
      progress: { stage: 'queued', progress: 0 },
      errorMessage: 'Groq is limiting requests. Qyntra tries again every 5 minutes.',
    });

    expect(screen.getByRole('heading', { name: 'Why it waits' })).toBeInTheDocument();
    expect(screen.getByText(/tries again every 5 minutes/)).toBeInTheDocument();
  });
});

describe('the header while a job is loading', () => {
  it('can already be closed', () => {
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <MemoryRouter>
          <GenerationJobDrawer jobId="j1" onClose={() => {}} onRetry={() => {}} onCancel={() => {}} />
        </MemoryRouter>
      </Wrapper>,
    );

    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Generation Queue Detail' })).toBeInTheDocument();
  });
});
