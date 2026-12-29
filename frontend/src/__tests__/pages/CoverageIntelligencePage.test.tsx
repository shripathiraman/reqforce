import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { CoverageIntelligencePage } from '@/pages/coverage/CoverageIntelligencePage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1/coverage';

const modules = [
  { name: 'Login', totalTickets: 3, coveredCount: 1, partialCount: 1, missingCount: 1, score: 44 },
  { name: 'Payments', totalTickets: 4, coveredCount: 0, partialCount: 0, missingCount: 4, score: 0 },
];
const ticket = { module: 'Login', priority: 'High', gaps: null };
const tickets = [
  { ...ticket, ticketId: 'REQ-1', title: 'Sign in', testCount: 3, expectedCount: 3, score: 100, status: 'covered' },
  {
    ...ticket,
    ticketId: 'REQ-2',
    title: 'Reset password',
    testCount: 1,
    expectedCount: 3,
    score: 33.3333,
    status: 'partial',
    gaps: { missingCriteria: ['Expired link'], missingEdgeCases: [], missingNFR: [], riskLevel: 'high' },
  },
  { ...ticket, ticketId: 'REQ-3', title: 'Pay by card', module: 'Payments', testCount: 0, expectedCount: 5, score: 0, status: 'missing' },
];

function serveCoverage(summary: object = { modules }, rows: object[] = tickets) {
  server.use(
    http.get(`${API}/summary`, () => HttpResponse.json(summary)),
    http.get(`${API}/tickets`, () => HttpResponse.json(rows)),
  );
}

function renderPage() {
  const Wrapper = createWrapper();
  return render(
    <Wrapper>
      <MemoryRouter>
        <CoverageIntelligencePage />
      </MemoryRouter>
    </Wrapper>,
  );
}

const ticketRow = (name: RegExp) => screen.findByRole('row', { name });

describe('Coverage page', () => {
  it('shows totals, modules and requirements from the API', async () => {
    serveCoverage();
    renderPage();

    const row = await ticketRow(/REQ-2/);
    expect(row).toHaveTextContent('Reset password');
    expect(row).toHaveTextContent('1 of 3');
    expect(row).toHaveTextContent('33%');
    expect(row).toHaveTextContent('Partial');

    const totals = screen.getByRole('list', { name: 'Totals' });
    expect(within(totals).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Requirements7',
      'Covered1',
      'Partial1',
      'No tests5',
    ]);
    expect(screen.getByRole('button', { name: /Login/ })).toHaveTextContent('44%');
  });

  it('says so when there are no requirements', async () => {
    serveCoverage({ modules: [] }, []);
    renderPage();

    expect(await screen.findByText('No requirements to measure yet')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows an error instead of numbers, and loads again on request', async () => {
    server.use(
      http.get(`${API}/summary`, () => new HttpResponse(null, { status: 500 })),
      http.get(`${API}/tickets`, () => new HttpResponse(null, { status: 500 })),
    );
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Coverage could not be loaded');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    serveCoverage();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await ticketRow(/REQ-1/)).toBeInTheDocument();
  });

  it('filters requirements by module and by text', async () => {
    serveCoverage();
    renderPage();
    await ticketRow(/REQ-1/);

    const login = screen.getByRole('button', { name: /Login/ });
    await userEvent.click(login);
    expect(login).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('row', { name: /REQ-3/ })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search requirements' }), 'reset');
    expect(screen.queryByRole('row', { name: /REQ-1/ })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /REQ-2/ })).toBeInTheDocument();
    expect(screen.getByText('1 of 3 requirements shown')).toBeInTheDocument();
  });

  it('opens a saved gap analysis, and offers none where there is none', async () => {
    serveCoverage();
    renderPage();
    const analysed = await ticketRow(/REQ-2/);
    expect(within(await ticketRow(/REQ-1/)).queryByRole('button')).not.toBeInTheDocument();

    const viewGaps = within(analysed).getByRole('button', { name: 'View gaps for REQ-2' });
    await userEvent.click(viewGaps);

    const panel = await screen.findByRole('dialog', { name: 'Reset password' });
    expect(panel).toHaveTextContent('Expired link');
    expect(panel).toHaveTextContent('High risk');
    expect(await findWcagViolations(panel)).toEqual([]);

    await userEvent.keyboard('{Escape}');
    expect(viewGaps).toHaveFocus();
  });

  it('breaks no WCAG 2.2 AA rule that a machine can check', async () => {
    serveCoverage();
    const { container } = renderPage();
    await ticketRow(/REQ-1/);

    expect(await findWcagViolations(container)).toEqual([]);
  });
});
