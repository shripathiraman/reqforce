import { http, HttpResponse } from 'msw';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EvalScoreCard } from '@/components/test-cases/EvalScoreCard';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1/evaluation';

const result = {
  testCaseId: 'tc-1',
  runId: 'run-1',
  overallScore: 0.72,
  passed: false,
  evaluatedAt: new Date().toISOString(),
  metrics: {
    correctness: { score: 0.84, passed: true, reason: 'Requirement coverage 80%.' },
    faithfulness: { score: 0.6, passed: false, reason: 'Unsupported: captcha.' },
  },
  costEuro: 0,
  modelUsed: 'heuristic-evaluator-v1',
};

let sent: unknown;
let evaluated: boolean;

beforeEach(() => {
  sent = undefined;
  evaluated = false;
  server.use(
    http.get(`${API}/results/tc-1/latest`, () =>
      evaluated ? HttpResponse.json(result) : HttpResponse.json({}, { status: 404 }),
    ),
    http.post(`${API}/trigger`, async ({ request }) => {
      sent = await request.json();
      evaluated = true;
      return HttpResponse.json({
        runId: 'run-1',
        status: 'completed',
        metricSet: 'full',
        testCaseCount: 1,
        averageScore: 0.72,
      });
    }),
  );
});

function renderCard() {
  render(<EvalScoreCard testCaseId="tc-1" />, { wrapper: createWrapper() });
  return userEvent.setup();
}

describe('the evaluation of a test case', () => {
  it('shows the new score when the evaluation is finished', async () => {
    const user = renderCard();
    expect(await screen.findByText('No Results Yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Full' }));
    expect(screen.getByRole('button', { name: 'Full' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Evaluate' }));

    expect(await screen.findByText('1 of 2 metrics passed')).toBeInTheDocument();
    expect(sent).toEqual({ testCaseIds: ['tc-1'], metricSet: 'full' });
    expect(screen.getByText('Unsupported: captcha.')).toBeInTheDocument();
    // Nothing keeps running after it
    await waitFor(() => expect(screen.getByRole('button', { name: 'Evaluate' })).toBeEnabled());
    expect(screen.queryByText(/job status/i)).not.toBeInTheDocument();
  });

  it('says that no AI model gives the score', async () => {
    renderCard();
    expect(await screen.findByText(/no AI model is asked/i)).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    evaluated = true;
    renderCard();
    await screen.findByText('1 of 2 metrics passed');
    expect(await findWcagViolations(document.body)).toEqual([]);
  });
});
