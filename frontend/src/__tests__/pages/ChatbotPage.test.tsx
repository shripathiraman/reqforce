import { delay, http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider } from '@/providers/AuthProvider';
import { FeatureFlagsProvider } from '@/providers/FeatureFlagsProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { ChatbotPage } from '@/pages/assistant/chatbot/ChatbotPage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const SESSIONS = 'http://localhost:3000/api/v1/chatbot/sessions';
const MESSAGES = `${SESSIONS}/s-1/messages`;

const question = { id: 'm-1', sessionId: 's-1', role: 'user', content: 'How good is DM-1?' };
const reply = {
  id: 'm-2',
  sessionId: 's-1',
  role: 'assistant',
  content: 'DM-1 scored **7 of 9**.',
  toolCalls: [
    { toolName: 'get_ticket', parameters: { key: 'DM-1' } },
    { toolName: 'get_ticket', parameters: { key: 'DM-9' } },
    { toolName: 'count_reviews', parameters: {} },
  ],
  toolResults: [{ key: 'DM-1', found: true }, { key: 'DM-9', found: false }, { open: 0 }],
};

let history: object[];

beforeEach(() => {
  history = [];
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  server.use(
    http.get(SESSIONS, () => HttpResponse.json([{ id: 's-1', title: 'About DM-1' }])),
    http.get(MESSAGES, () => HttpResponse.json(history)),
  );
});

function showPage() {
  return render(
    <AuthProvider>
      <FeatureFlagsProvider>
        <ThemeProvider>
          <ChatbotPage />
        </ThemeProvider>
      </FeatureFlagsProvider>
    </AuthProvider>,
    { wrapper: createWrapper() },
  );
}

async function ask(text: string) {
  await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), text);
  await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
}

it('shows an answer and the data behind it', async () => {
  history = [question, reply];
  const { container } = showPage();

  const conversation = await screen.findByRole('log', { name: 'Conversation' });

  expect(await within(conversation).findByText('7 of 9')).toBeInTheDocument();
  expect(within(conversation).getByText('Based on: DM-1, number of open reviews')).toBeInTheDocument();
  expect(await findWcagViolations(container)).toEqual([]);
});

it('shows the question while the answer is on its way', async () => {
  server.use(
    http.post(MESSAGES, async () => {
      await delay(150);
      history = [question, reply];
      return HttpResponse.json(reply, { status: 201 });
    }),
  );
  showPage();

  await ask('How good is DM-1?');

  const conversation = screen.getByRole('log', { name: 'Conversation' });
  expect(await within(conversation).findByText('How good is DM-1?')).toBeInTheDocument();
  expect(within(conversation).getByText('Looking for the answer')).toBeInTheDocument();
  expect(await within(conversation).findByText('7 of 9')).toBeInTheDocument();
  expect(within(conversation).getAllByText('How good is DM-1?')).toHaveLength(1);
});

it('says why there is no answer, and keeps the question', async () => {
  server.use(
    http.post(MESSAGES, () => {
      history = [question];
      return HttpResponse.json(
        { statusCode: 409, message: 'No AI key is configured.' },
        { status: 409 },
      );
    }),
  );
  showPage();

  await ask('How good is DM-1?');

  expect(await screen.findByRole('alert')).toHaveTextContent('No AI key is configured.');
  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('How good is DM-1?');
});

it('claims nothing about the system that it does not know', async () => {
  showPage();

  await screen.findByRole('button', { name: 'About DM-1' });

  expect(screen.queryByText(/GPT-4o-mini|Healthy|REQF/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /View Docs/ })).not.toBeInTheDocument();
});

it('does not load a picture that an answer names', async () => {
  history = [{ ...reply, content: 'Look: ![score](https://example.com/x.png?d=secret)' }];
  const { container } = showPage();

  expect(await screen.findByText(/Look:/)).toHaveTextContent('Look: score');
  expect(container.querySelector('img')).toBeNull();
});

it('asks what was wrong with a bad answer', async () => {
  history = [question, reply];
  let sent: unknown;
  server.use(
    http.patch('http://localhost:3000/api/v1/chatbot/messages/m-2/feedback', async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ ...reply, feedbackRating: 'negative' });
    }),
  );
  const { container } = showPage();

  await userEvent.click(await screen.findByRole('button', { name: 'Not helpful' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'What could be improved?' }), 'Too long');
  expect(await findWcagViolations(container)).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

  await waitFor(() => expect(sent).toEqual({ rating: 'negative', comment: 'Too long' }));
  expect(await screen.findByText(/Feedback submitted/)).toBeInTheDocument();
});
