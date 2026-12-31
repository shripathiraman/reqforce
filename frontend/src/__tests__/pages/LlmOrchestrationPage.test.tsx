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

  describe('scoring instructions', () => {
    const ruleSet = (id: string, name: string) => ({ id, name, checks: [], version: 1, updatedAt: '' });
    const rules = {
      standard: ruleSet('standard', 'Company standard'),
      ruleSets: [ruleSet('gaming', 'Gaming'), ruleSet('payments', 'Payments')],
      projects: [],
      limits: { rejectedUpTo: 3, readyFrom: 8 },
    };
    let prompt: unknown;

    beforeEach(() => {
      prompt = undefined;
      server.use(
        http.get(`${API}/quality-rules`, () => HttpResponse.json(rules)),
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
      expect(await screen.findByDisplayValue('About gaming')).toBeInTheDocument();
      screen.getByRole('combobox', { name: 'Rule set' }).focus();
      await view.user.keyboard('{Enter}');
      await view.user.click(await screen.findByRole('option', { name: 'Payments' }));
      const field = await screen.findByDisplayValue('About payments');
      await view.user.clear(field);
      await view.user.type(field, 'Think of refunds');
      return view;
    };

    it('says where to start when there is no rule set', async () => {
      server.use(
        http.get(`${API}/quality-rules`, () => HttpResponse.json({ ...rules, ruleSets: [] })),
      );
      const { user } = renderPage();

      await user.click(await screen.findByRole('tab', { name: 'Scoring Instructions' }));

      expect(await screen.findByRole('link', { name: 'Quality Rules' })).toHaveAttribute(
        'href',
        '/quality-rules',
      );
    });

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

describe('Prompt preview', () => {
  it('shows what AI gets for a real ticket of the chosen project', async () => {
    const asked: unknown[] = [];
    server.use(
      http.get(`${API}/jira/projects`, () =>
        HttpResponse.json([
          { id: '1', projectKey: 'DM', projectName: 'Demo' },
          { id: '2', projectKey: 'PAY', projectName: 'Cards' },
        ]),
      ),
      http.post(`${API}/jira/projects/:key/prompt-preview`, async ({ request, params }) => {
        asked.push([params.key, await request.json()]);
        return HttpResponse.json({
          xml: '<ticket><key>PAY-7</key></ticket>',
          systemPrompt: 'You read requirements.',
          sampleTicketKey: 'PAY-7',
          fieldBreakdown: { primary: ['customfield_1'], context: [], excluded: [] },
          emptyFields: ['customfield_1'],
        });
      }),
    );
    render(
      <MemoryRouter>
        <LlmOrchestrationPage />
      </MemoryRouter>,
      { wrapper: createWrapper() },
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Prompt Preview' }));
    await user.click(await screen.findByRole('combobox', { name: 'Project' }));
    await user.click(await screen.findByRole('option', { name: 'Cards (PAY)' }));

    expect(await screen.findByText('<ticket><key>PAY-7</key></ticket>')).toBeInTheDocument();
    expect(screen.getByText('You read requirements.')).toBeInTheDocument();
    expect(screen.getByText(/customfield_1/)).toHaveTextContent('empty in this ticket');
    // The saved settings of the project
    expect(asked).toEqual([['PAY', {}]]);
    expect(await findWcagViolations(document.body)).toEqual([]);
  });
});
