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
  requirementScoring: { ...tuning, confidenceLimit: 70 },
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

  it('leaves the preview of a ticket to Connector Settings', async () => {
    renderPage();
    expect(await screen.findByRole('tab', { name: 'Global Setup' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Prompt Preview' })).not.toBeInTheDocument();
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

  it('changes how sure the AI must be when it scores a ticket', async () => {
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Workflow Tuning' }));
    const settings = screen.getAllByRole('button', { name: 'Settings' });

    await user.click(settings[0]);
    expect(await screen.findByLabelText('Max Tokens')).toBeInTheDocument();
    expect(screen.queryByLabelText(/How sure/)).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(settings[1]);
    const field = await screen.findByLabelText('How sure the AI must be (%)');
    expect(field).toHaveValue(70);
    await user.clear(field);
    await user.type(field, '85');
    expect(await findWcagViolations(await screen.findByRole('dialog'))).toEqual([]);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save Routing Policy' }));

    await vi.waitFor(() =>
      expect(saved).toMatchObject({ requirementScoring: { confidenceLimit: 85 } }),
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

  it('has no scoring instructions, which belong to a rule set', async () => {
    renderPage();

    expect(await screen.findByRole('tab', { name: 'Workflow Tuning' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Scoring Instructions' })).not.toBeInTheDocument();
  });
});
