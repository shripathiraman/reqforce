import { http, HttpResponse } from 'msw';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { TestCaseDrawer } from '@/components/test-cases/TestCaseDrawer';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const testCase = {
  id: 'tc-1',
  testCaseId: 7,
  ticketId: 't-1',
  ticketKey: 'DM-1',
  title: 'Sign-in is refused without a password',
  module: 'Login',
  type: 'negative',
  priority: 'high',
  status: 'pending_review',
  tags: [],
  steps: [
    {
      stepNumber: 1,
      precondition: 'a registered user is on the sign-in page\nAssumption: sign-in uses a password',
      action: 'When the user submits an empty password',
      inputData: 'maria@example.com',
      expectedResult: 'a message asks for a password\nthe user stays signed out',
    },
  ],
};

let sent: Record<string, unknown> | undefined;

beforeEach(() => {
  sent = undefined;
  localStorage.setItem('access_token', 'token');
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', name: 'Ada', role: 'admin' }));
  server.use(
    http.get(`${API}/settings/feature-flags`, () =>
      HttpResponse.json({
        flags: {
          test_case_editor_tiptap: {
            key: 'test_case_editor_tiptap',
            name: 'Editor',
            enabled: true,
            rollout: 100,
          },
        },
      }),
    ),
    http.get(`${API}/test-cases/tc-1`, () => HttpResponse.json(testCase)),
    http.get(`${API}/evaluation/results/tc-1/latest`, () =>
      HttpResponse.json({}, { status: 404 }),
    ),
    http.patch(`${API}/test-cases/tc-1`, async ({ request }) => {
      sent = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(testCase);
    }),
  );
});

async function openScenario() {
  render(
    <AuthProvider>
      <FeatureFlagsProvider>
        <TestCaseDrawer testCaseId="tc-1" onClose={() => {}} />
      </FeatureFlagsProvider>
    </AuthProvider>,
    { wrapper: createWrapper() },
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('tab', { name: 'Scenario' }));
  return user;
}

const lines = () =>
  Array.from(screen.getByRole('tabpanel').querySelectorAll('[data-kind]'), (line) => line.textContent);

describe('a test case as a Gherkin scenario', () => {
  it('reads as Given, When and Then, with each keyword written once', async () => {
    await openScenario();

    expect(lines()).toEqual([
      'Scenario: Sign-in is refused without a password',
      'Given a registered user is on the sign-in page',
      '# Assumption: sign-in uses a password',
      'When the user submits an empty password',
      'And the input is: maria@example.com',
      'Then a message asks for a password',
      'And the user stays signed out',
    ]);
    expect(await findWcagViolations(screen.getByRole('dialog'))).toEqual([]);
  });

  it('keeps every line of a part that is edited', async () => {
    const user = await openScenario();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    await user.type(screen.getByRole('textbox', { name: 'Then' }), '\nthe field is marked');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(sent).toBeDefined());
    expect(sent?.steps).toMatchObject([
      {
        precondition: testCase.steps[0].precondition,
        expectedResult: 'a message asks for a password\nthe user stays signed out\nthe field is marked',
      },
    ]);
  });
});
