import { useEffect, useRef, useState } from 'react';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useChatMessages, useChatSessions } from '@/hooks/useChat';
import {
  useCreateChatSession,
  useDeleteChatSession,
  useSendMessage,
} from '@/hooks/useChatMutations';
import { Send, Trash2, Bot, User, Sparkles, Plus, MessageSquare } from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { getErrorMessage } from '@/utils/http';
import { MarkdownRenderer } from '@/components/shared/MarkdownRenderer';
import { MessageFeedback } from '@/components/shared/MessageFeedback';

const suggestedPrompts = [
  'Show me pending test case reviews',
  'What is my current budget usage?',
  'Generate edge cases for login flow',
  'Summarize recent generation activity',
];

export function ChatbotPage() {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { data: sessions, isLoading: isLoadingSessions } = useChatSessions();
  const [currentSessionId, setCurrentSessionId] = useState<string | undefined>();
  const activeSessionId = currentSessionId ?? sessions?.[0]?.id;
  const { 
    data: messages = [], 
    isLoading: isLoadingMessages,
    isError: isMessagesError 
  } = useChatMessages(activeSessionId, !!activeSessionId);

  const createSession = useCreateChatSession();
  const sendMutation = useSendMessage();
  const deleteSession = useDeleteChatSession();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sendMutation.isPending]);

  // If sessions load and we don't have one selected, default to the first
  useEffect(() => {
    if (!currentSessionId && sessions?.[0]?.id) {
      setCurrentSessionId(sessions[0].id);
    }
  }, [sessions, currentSessionId]);

  const ensureSession = async (): Promise<string | undefined> => {
    if (activeSessionId) {
      return activeSessionId;
    }

    try {
      const session = await createSession.mutateAsync('New Chat');
      setCurrentSessionId(session.id);
      return session.id;
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to start a chat session'));
      return undefined;
    }
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || sendMutation.isPending) return;

    const sessionId = await ensureSession();
    if (!sessionId) return;

    sendMutation.mutate(
      { sessionId, content: trimmed },
      {
        onError: (error: unknown) => {
          toast.error(getErrorMessage(error, 'Failed to send message'));
        },
      },
    );
    setInput('');
  };

  const handleClear = async () => {
    if (!activeSessionId) return;

    try {
      await deleteSession.mutateAsync(activeSessionId);
      setCurrentSessionId(undefined);
      toast.success('Chat session cleared');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to clear chat session'));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <PageContainer
      title="Smart Helper"
      description="Ask questions about your test cases, budget, and generation pipeline."
      actions={
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                const session = await createSession.mutateAsync('New Chat');
                setCurrentSessionId(session.id);
                toast.success('New chat session created');
              } catch (error: unknown) {
                toast.error(getErrorMessage(error, 'Failed to create session'));
              }
            }}
            disabled={createSession.isPending}
          >
            <Plus className="mr-1.5 h-4 w-4" /> New Chat
          </Button>
          <Button variant="outline" size="sm" onClick={handleClear} disabled={!activeSessionId || deleteSession.isPending}>
            <Trash2 className="mr-1.5 h-4 w-4" /> Delete Chat
          </Button>
        </div>
      }
    >
      <ErrorBoundary>
        <div className="flex gap-4 h-[calc(100vh-260px)] min-h-[500px]">
          {/* Session Sidebar */}
          <Card className="w-64 shrink-0 flex flex-col overflow-hidden">
            <div className="p-3 border-b bg-muted/30">
              <h3 className="text-sm font-semibold">Conversations</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {isLoadingSessions ? (
                <div className="flex flex-col gap-2 p-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-9 w-full bg-muted animate-pulse rounded" />
                  ))}
                </div>
              ) : sessions && sessions.length > 0 ? (
                sessions.map((session) => (
                  <button
                    key={session.id}
                    onClick={() => setCurrentSessionId(session.id)}
                    className={cn(
                      'flex items-center gap-2 w-full rounded-md px-3 py-2 text-left text-sm transition-all duration-200',
                      session.id === activeSessionId
                        ? 'bg-primary/10 text-primary font-medium border-l-2 border-primary'
                        : 'hover:bg-muted/50 text-muted-foreground'
                    )}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    <span className="truncate">{session.title || 'New Chat'}</span>
                  </button>
                ))
              ) : (
                <div className="p-4 text-center">
                  <p className="text-xs text-muted-foreground">No conversations yet.</p>
                </div>
              )}
            </div>
          </Card>

          {/* Chat Panel */}
          <Card className="flex flex-1 flex-col overflow-hidden border-primary/10">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {isLoadingMessages ? (
              <div className="flex h-full items-center justify-center">
                <div className="flex flex-col items-center gap-2">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <p className="text-xs text-muted-foreground font-medium">Loading conversation...</p>
                </div>
              </div>
            ) : isMessagesError ? (
              <div className="flex h-full items-center justify-center">
                <p className="text-sm text-destructive">Failed to load messages. Please try again.</p>
              </div>
            ) : messages.length === 0 && !sendMutation.isPending ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                  <Sparkles className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold">How can I help?</h3>
                  <p className="text-sm text-muted-foreground mt-1">Ask about test cases, budgets, or generation status.</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 mt-2">
                  {suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => setInput(prompt)}
                      className="rounded-full border px-3 py-1.5 text-xs hover:bg-muted transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) :
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn('flex gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300', msg.role === 'user' ? 'justify-end' : 'justify-start')}
                >
                {msg.role === 'assistant' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                )}
                <div
                  className={cn(
                    'rounded-lg px-4 py-2.5 text-sm',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground max-w-[70%]'
                      : 'bg-muted max-w-[85%]'
                  )}
                >
                  {msg.role === 'assistant' ? (
                    <MarkdownRenderer content={msg.content} />
                  ) : (
                    msg.content
                  )}
                  {msg.role === 'assistant' && (
                    <MessageFeedback 
                      messageId={msg.id} 
                      existingRating={msg.feedbackRating}
                      existingComment={msg.feedbackComment}
                    />
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}

            {sendMutation.isPending && (
              <div className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <div className="rounded-lg bg-muted px-4 py-2.5">
                  <div className="flex gap-1">
                    <div className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: '0ms' }} />
                    <div className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: '150ms' }} />
                    <div className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t p-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message..."
                  rows={1}
                  maxLength={4000}
                  className="w-full resize-none rounded-md border bg-transparent px-3 py-2 pr-16 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <span className={cn(
                  'absolute right-3 bottom-2.5 text-[10px] tabular-nums',
                  input.length > 3500 ? 'text-amber-500' : 'text-muted-foreground/50'
                )}>
                  {input.length}/4000
                </span>
              </div>
              <Button onClick={handleSend} disabled={!input.trim() || sendMutation.isPending} size="icon">
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
