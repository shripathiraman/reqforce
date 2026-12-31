import { http, HttpResponse } from 'msw';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'sonner';
import { MemoryRouter } from 'react-router-dom';
import { LlmOrchestrationPage } from '@/pages/admin/llm/LlmOrchestrationPage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';

const tuning = {
  temperature: 0.1,
  maxTokens: 1024,
  timeoutMs: 15000,
  topP: 1,
  frequencyPenalty: 0,
  presencePenalty: 0,
  responseMode: 'schema',
  streaming: false,
  retryCount: 2,
  budgetCeilingUsd: 0.05,
  loggingEnabled: true,
  primaryModel: null,
  fallbackModel: null,
};

// The factory settings of the API. See docs/specs/llm-calls.md.
const config = {
  primary: {
    provider: 'groq',
    apiKey: '',
    simpleModel: 'openai/gpt-oss-20b',
    largeModel: 'openai/gpt-oss-120b',
  },
  fallback: {
    provider: 'openai',
    apiKey: '',
    simpleModel: 'gpt-6-luna',
    largeModel: 'gpt-6.2-sol',
  },
  requirementParsing: tuning,
  requirementScoring: tuning,
  testCaseGeneration: tuning,
  deepevalEvaluation: tuning,
  smartHelper: tuning,
  intentClassification: tuning,
  maxConcurrency: 5,
  retryBackoffBaseMs: 1000,
};

let saved: unknown;

beforeEach(() => {
  saved = undefined;
  server.use(
    http.get(`${API}/settings/llm`, () => HttpResponse.json(config)),
    http.get(`${API}/settings/llm/provider-statuses`, () => HttpResponse.json([])),
    http.patch(`${API}/settings/llm`, async ({ request }) => {
      saved = await request.json();
      return HttpResponse.json(config);
    }),
  );
});

function renderPage() {
  const view = render(
    <MemoryRouter>
      <Toaster />
      <LlmOrchestrationPage />
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  return { ...view, user: userEvent.setup() };
}

describe('LlmOrchestrationPage', () => {
  it('offers no switch for a cache that does not exist', async () => {
    renderPage();
    expect(await screen.findByLabelText('Max Concurrency')).toBeInTheDocument();
    expect(screen.queryByText(/cache/i)).not.toBeInTheDocument();
  });

  it('shows the models that the API uses', async () => {
    renderPage();

    const model = (name: string) => screen.findByRole('combobox', { name });
    expect(await model('Primary standard model')).toHaveTextContent('openai/gpt-oss-20b');
    expect(await model('Primary advanced model')).toHaveTextContent('openai/gpt-oss-120b');
    expect(await model('Fallback standard model')).toHaveTextContent('gpt-6-luna');
    expect(await model('Fallback advanced model')).toHaveTextContent('gpt-6.2-sol');
  });

  it('offers only the providers that can be called', async () => {
    const { user } = renderPage();

    (await screen.findByRole('combobox', { name: 'Primary provider' })).focus();
    await user.keyboard('{Enter}');

    const options = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Groq',
      'OpenAI',
      'Google Gemini',
    ]);
  });

  it('saves a new key', async () => {
    const { user } = renderPage();

    await user.type(await screen.findByLabelText('Groq API Key'), 'test-key');
    await user.click(screen.getByRole('button', { name: 'Save Routing Policy' }));

    await vi.waitFor(() =>
      expect(saved).toMatchObject({ primary: { provider: 'groq', apiKey: 'test-key' } }),
    );
  });

  it('meets WCAG 2.2 AA, the advanced settings included', async () => {
    const { container, user } = renderPage();
    await screen.findByLabelText('Groq API Key');
    expect(await findWcagViolations(container)).toEqual([]);

    await user.click(screen.getByRole('tab', { name: 'Workflow Tuning' }));
    expect(await findWcagViolations(container)).toEqual([]);

    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    expect(await findWcagViolations(await screen.findByRole('dialog'))).toEqual([]);
  });

  describe('scoring instructions', () => {
    const templates = [
      { id: 'standard', name: 'Company standard', isStandard: true, rules: [] },
      { id: 'payments', name: 'Payments', isStandard: false, rules: [] },
    ];
    let prompt: unknown;

    beforeEach(() => {
      prompt = undefined;
      server.use(
        http.get(`${API}/templates`, () => HttpResponse.json(templates)),
        http.get(`${API}/templates/:id/prompt`, ({ params }) =>
          HttpResponse.json({ templateId: params.id, prompt: `About ${params.id}`, synced: true }),
        ),
      );
    });

    const saves = (synced: boolean) =>
      server.use(
        http.put(`${API}/templates/payments/prompt`, async ({ request }) => {
          prompt = await request.json();
          return HttpResponse.json({ templateId: 'payments', prompt: 'Think of refunds', synced });
        }),
      );

    const editPayments = async () => {
      const view = renderPage();
      await view.user.click(await screen.findByRole('tab', { name: 'Scoring Instructions' }));
      expect(await screen.findByDisplayValue('About standard')).toBeInTheDocument();
      screen.getByRole('combobox', { name: 'Rules' }).focus();
      await view.user.keyboard('{Enter}');
      await view.user.click(await screen.findByRole('option', { name: 'Payments' }));
      const field = await screen.findByDisplayValue('About payments');
      await view.user.clear(field);
      await view.user.type(field, 'Think of refunds');
      return view;
    };

    it('saves the instructions of a rule set', async () => {
      saves(true);
      const { container, user } = await editPayments();
      expect(await findWcagViolations(container)).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'Save instructions' }));

      expect(await screen.findByText('Instructions saved')).toBeInTheDocument();
      expect(prompt).toEqual({ prompt: 'Think of refunds' });
    });

    it('warns when Langfuse still has the old text', async () => {
      saves(false);
      const { user } = await editPayments();

      await user.click(screen.getByRole('button', { name: 'Save instructions' }));

      expect(await screen.findByText(/Langfuse still has the old text/)).toBeInTheDocument();
    });

    it('keeps the text when saving fails', async () => {
      server.use(
        http.put(`${API}/templates/payments/prompt`, () =>
          HttpResponse.json({ message: 'The database is away' }, { status: 500 }),
        ),
      );
      const { user } = await editPayments();

      await user.click(screen.getByRole('button', { name: 'Save instructions' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('The database is away');
      expect(screen.getByDisplayValue('Think of refunds')).toBeInTheDocument();
    });
  });
});
