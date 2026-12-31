import { http, HttpResponse } from 'msw';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { BudgetPage } from '@/pages/admin/budget/BudgetPage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const settings = {
  monthlyBudgetEur: 25,
  alertThresholdPercent: 80,
  allocation: { generation: 40, chatbot: 40, parsing: 20 },
  exhaustionBehavior: 'fallback_to_groq',
};

let saved: unknown;

beforeEach(() => {
  saved = undefined;
  server.use(
    http.get(`${API}/settings/feature-flags`, () => HttpResponse.json({ flags: {} })),
    http.get(`${API}/settings/budget`, () => HttpResponse.json(settings)),
    http.get(`${API}/settings/budget/usage`, () =>
      HttpResponse.json({
        totalCost: 21,
        limit: 25,
        percentage: 84,
        currency: 'EUR',
        period: '2026-12',
        breakdown: {},
      }),
    ),
    http.patch(`${API}/settings/budget`, async ({ request }) => {
      saved = await request.json();
      return HttpResponse.json(saved as object);
    }),
  );
});

function renderPage() {
  const view = render(
    <MemoryRouter>
      <AuthProvider>
        <FeatureFlagsProvider>
          <BudgetPage />
        </FeatureFlagsProvider>
      </AuthProvider>
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  return { ...view, user: userEvent.setup() };
}

describe('BudgetPage', () => {
  it('lets an admin stop AI calls when the budget is used up', async () => {
    const { user } = renderPage();

    // The form starts again once the saved settings arrive.
    await screen.findByDisplayValue('25');
    const choice = screen.getByRole('combobox', { name: 'When the budget is used up' });
    expect(choice).toHaveTextContent('Use only Groq');
    choice.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('option', { name: 'Stop all AI calls' });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(choice).toHaveTextContent('Stop all AI calls');
    await user.click(screen.getByRole('button', { name: 'Save Budget' }));

    await vi.waitFor(() =>
      expect(saved).toEqual({ ...settings, exhaustionBehavior: 'hard_stop' }),
    );
  });

  it('warns from the alert threshold on', async () => {
    renderPage();

    expect(await screen.findByText(/84.0% of your monthly budget/)).toHaveTextContent(
      'threshold: 80%',
    );
  });

  it('meets WCAG 2.2 AA', async () => {
    const { container } = renderPage();
    await screen.findByLabelText('Monthly Limit');

    expect(await findWcagViolations(container)).toEqual([]);
  });
});
