import { useEffect, useId, useRef, useState } from 'react';
import { Bot, Loader2, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { MarkdownRenderer } from '@/components/shared/MarkdownRenderer';
import { MessageFeedback } from '@/components/shared/MessageFeedback';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useChatMessages, useChatSessions } from '@/hooks/useChat';
import {
  useCreateChatSession,
  useDeleteChatSession,
  useSendMessage,
} from '@/hooks/useChatMutations';
import type { ChatMessage } from '@/types/chatbot.types';
import { cn } from '@/utils/cn';
import { getErrorMessage } from '@/utils/http';

const MAX_LENGTH = 4000;
const NEW_CHAT = 'New Chat';

const suggestedPrompts = [
  'Which tickets need a fix?',
  'How many test cases wait for approval?',
  'How many requirement reviews are open?',
  'How much of my AI budget did I use today?',
];

const sourceNames: Record<string, string> = {
  search_tickets: 'ticket search',
  count_tickets: 'number of tickets',
  count_test_cases: 'number of test cases',
  count_reviews: 'number of open reviews',
  get_budget: 'your AI budget',
};

function sourcesOf({ toolCalls, toolResults }: ChatMessage): string[] {
  return (toolCalls ?? []).flatMap(({ toolName, parameters }, index) => {
    if (toolResults?.[index]?.found === false) return [];
    return parameters.key ?? sourceNames[toolName] ?? [];
  });
}

function Question({ children }: { children: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg bg-primary px-4 py-3 text-sm text-primary-foreground">
        <span className="sr-only">You: </span>
        <span>{children}</span>
      </div>
    </div>
  );
}

function Answer({ message }: { message: ChatMessage }) {
  const sources = sourcesOf(message);
  return (
    <div className="max-w-[95%] break-words rounded-lg border bg-muted/50 px-4 py-3 text-sm">
      <span className="sr-only">Smart Helper: </span>
      <MarkdownRenderer content={message.content} />
      <div className="mt-3 border-t pt-2">
        {sources.length > 0 && (
          <p className="text-xs text-muted-foreground">Based on: {sources.join(', ')}</p>
        )}
        <MessageFeedback
          messageId={message.id}
          existingRating={message.feedbackRating}
          existingComment={message.feedbackComment}
        />
      </div>
    </div>
  );
}

export function ChatbotPage() {
  const inputId = useId();
  const [input, setInput] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { data: sessions = [], isLoading: isLoadingSessions } = useChatSessions();
  const sessionId = selectedId ?? sessions[0]?.id;
  const { data: messages = [], isLoading, isError, refetch } = useChatMessages(sessionId);
  const createSession = useCreateChatSession();
  const deleteSession = useDeleteChatSession();
  const send = useSendMessage();

  const isHere = send.variables?.sessionId === sessionId;
  const isAnswering = send.isPending && isHere;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, isAnswering]);

  const startSession = async () => {
    try {
      const session = await createSession.mutateAsync(NEW_CHAT);
      setSelectedId(session.id);
      return session.id;
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to start a chat'));
      return undefined;
    }
  };

  const handleSend = async () => {
    const content = input.trim();
    if (!content || send.isPending || createSession.isPending) return;
    const target = sessionId ?? (await startSession());
    if (!target) return;
    setInput('');
    send.mutate(
      { sessionId: target, content },
      // So that the person can try again without typing it again
      { onError: () => setInput((current) => current || content) },
    );
  };

  const handleDelete = async () => {
    if (!sessionId) return;
    try {
      await deleteSession.mutateAsync(sessionId);
      setSelectedId(undefined);
      toast.success('Chat deleted');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to delete the chat'));
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  const applyPrompt = (prompt: string) => {
    setInput(prompt);
    inputRef.current?.focus();
  };

  return (
    <PageContainer
      title="Smart Helper"
      description="Ask about your tickets, test cases, reviews and AI budget. It reads data and changes nothing."
      className="max-w-none"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={startSession} disabled={createSession.isPending}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden /> New Chat
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDelete}
            disabled={!sessionId || deleteSession.isPending}
          >
            <Trash2 className="mr-1.5 h-4 w-4" aria-hidden /> Delete Chat
          </Button>
        </>
      }
    >
      <ErrorBoundary>
        <div className="flex flex-col gap-4 lg:h-[calc(100vh-210px)] lg:flex-row">
          <Card className="flex max-h-48 shrink-0 flex-col overflow-hidden lg:max-h-none lg:w-64">
            <h2 className="border-b p-3 text-sm font-semibold">Chats</h2>
            <ul className="flex-1 space-y-1 overflow-y-auto p-2">
              {sessions.map((session) => (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(session.id)}
                    aria-current={session.id === sessionId ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring',
                      session.id === sessionId
                        ? 'bg-primary/10 font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-muted',
                    )}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate">{session.title || NEW_CHAT}</span>
                  </button>
                </li>
              ))}
              {sessions.length === 0 && (
                <li className="p-3 text-sm text-muted-foreground">
                  {isLoadingSessions ? 'Loading chats' : 'No chats yet'}
                </li>
              )}
            </ul>
          </Card>

          <Card className="flex h-[80vh] min-w-0 flex-col overflow-hidden lg:h-auto lg:flex-1">
            <div
              role="log"
              aria-label="Conversation"
              className="relative flex-1 space-y-4 overflow-y-auto p-4"
            >
              {isLoading && <p className="text-sm text-muted-foreground">Loading the conversation</p>}
              {isError && (
                <div className="text-sm">
                  <p>The conversation could not be loaded.</p>
                  <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                    Try again
                  </Button>
                </div>
              )}
              {!isLoading && !isError && messages.length === 0 && (
                <div className="mx-auto max-w-md py-8 text-center">
                  <Bot className="mx-auto h-10 w-10 text-primary" aria-hidden />
                  <h2 className="mt-3 text-lg font-semibold">What do you want to know?</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Name a ticket, such as DM-1, and ask about its score, status or test cases.
                  </p>
                </div>
              )}
              {messages.map((message) =>
                message.role === 'user' ? (
                  <Question key={message.id}>{message.content}</Question>
                ) : (
                  <Answer key={message.id} message={message} />
                ),
              )}
              {isAnswering && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
                  <span>Looking for the answer</span>
                </p>
              )}
              <div ref={endRef} />
            </div>

            <div className="border-t p-4">
              {send.isError && isHere && (
                <p role="alert" className="mb-3 rounded-md border border-destructive p-3 text-sm">
                  {getErrorMessage(send.error, 'There is no answer. Try again.')}
                </p>
              )}
              <label htmlFor={inputId} className="mb-1 block text-sm font-medium">
                Message
              </label>
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  id={inputId}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={2}
                  maxLength={MAX_LENGTH}
                  className="min-w-0 flex-1 resize-none rounded-md border border-muted-foreground bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                />
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || send.isPending || createSession.isPending}
                  size="icon"
                  className="h-11 w-11"
                  aria-label="Send message"
                >
                  <Send className="h-5 w-5" aria-hidden />
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Enter sends, Shift+Enter starts a new line. {input.length}/{MAX_LENGTH} characters. An AI
                writes the answers, so check what matters.
              </p>
            </div>
          </Card>

          <Card className="shrink-0 p-3 lg:w-64">
            <h2 className="text-sm font-semibold">Try asking</h2>
            <ul className="mt-3 space-y-2">
              {suggestedPrompts.map((prompt) => (
                <li key={prompt}>
                  <button
                    type="button"
                    onClick={() => applyPrompt(prompt)}
                    className="w-full rounded-md border p-3 text-left text-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {prompt}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
