import { http, HttpResponse } from 'msw';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestConsoleTab } from '@/pages/admin/rule-engine/TestConsoleTab';
import type { ScoringTemplate } from '@/types/scoring-config.types';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';
const template = {
  id: 't-1',
  name: 'Standard',
  rules: [{ id: 'r1', name: 'Has criteria', enabled: true, points: 4 }],
} as ScoringTemplate;

async function run(answer: object[]) {
  let sent: unknown;
  server.use(
    http.get(`${API}/jira/projects`, () =>
      HttpResponse.json([{ id: 'p-1', projectKey: 'DM', projectName: 'Demo' }]),
    ),
    http.post(`${API}/projects/p-1/scoring-config/test`, async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json(answer);
    }),
  );
  const user = userEvent.setup();
  const { container } = render(<TestConsoleTab templates={[template]} />, { wrapper: createWrapper() });
  await user.click(screen.getByRole('combobox', { name: 'Project' }));
  await user.click(await screen.findByRole('option', { name: 'Demo (DM)' }));
  await user.click(screen.getByRole('combobox', { name: 'Template to Test' }));
  await user.click(await screen.findByRole('option', { name: 'Standard' }));
  expect(screen.getByRole('combobox', { name: 'Sample Size' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Run Dry-Run' }));
  return { container, sent: () => sent };
}

describe('Rule Engine test console', () => {
  it('shows what the rules of a template would change', async () => {
    const { container, sent } = await run([
      {
        ticketKey: 'DM-1',
        summary: 'Log in',
        currentScore: 6,
        proposedScore: 4,
        delta: -2,
        firedRules: ['Has criteria (+4)'],
      },
    ]);

    expect(await screen.findByRole('row', { name: /DM-1/ })).toHaveTextContent('Has criteria (+4)');
    expect(sent()).toEqual({ rules: template.rules, limit: 5 });
    expect(await findWcagViolations(container)).toEqual([]);
  });

  it('says that the project has no scored tickets', async () => {
    await run([]);

    expect(await screen.findByText('No scored tickets found in this project.')).toBeInTheDocument();
  });
});
