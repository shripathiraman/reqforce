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
      className="max-w-none"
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
        <div className="flex gap-4 h-[calc(100vh-210px)] w-full">
          {/* 1. Left Sidebar: Session History */}
          <Card className="w-64 shrink-0 flex flex-col overflow-hidden border-border/50">
            <div className="p-3 border-b bg-muted/30">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                Conversations
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {isLoadingSessions ? (
                <div className="flex flex-col gap-2 p-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-9 w-full bg-muted animate-pulse rounded" />
                  ))}
                </div>
              ) : sessions && sessions.length > 0 ? (
                sessions.map((session) => (
                  <button
                    key={session.id}
                    onClick={() => setCurrentSessionId(session.id)}
                    className={cn(
                      'flex items-center gap-2 w-full rounded-md px-3 py-2 text-left text-sm transition-all duration-200 group',
                      session.id === activeSessionId
                        ? 'bg-primary/10 text-primary font-medium border-l-2 border-primary shadow-sm'
                        : 'hover:bg-muted/50 text-muted-foreground'
                    )}
                  >
                    <MessageSquare className={cn("h-4 w-4 shrink-0", session.id === activeSessionId ? "text-primary" : "text-muted-foreground/50")} />
                    <span className="truncate">{session.title || 'New Chat'}</span>
                  </button>
                ))
              ) : (
                <div className="p-4 text-center mt-4">
                  <div className="mx-auto w-8 h-8 rounded-full bg-muted flex items-center justify-center mb-2">
                    <MessageSquare className="h-4 w-4 text-muted-foreground/30" />
                  </div>
                  <p className="text-xs text-muted-foreground">No conversations yet.</p>
                </div>
              )}
            </div>
          </Card>

          {/* 2. Main Chat Panel */}
          <Card className="flex flex-1 flex-col overflow-hidden border-primary/10 shadow-lg bg-card/50 backdrop-blur-sm">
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
                  <div className="bg-destructive/10 p-4 rounded-lg text-center max-w-sm">
                    <p className="text-sm text-destructive font-medium">Failed to load messages.</p>
                    <Button variant="link" size="sm" onClick={() => window.location.reload()}>Retry</Button>
                  </div>
                </div>
              ) : messages.length === 0 && !sendMutation.isPending ? (
                <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
                  <div className="relative">
                    <div className="absolute -inset-4 rounded-full bg-primary/5 animate-pulse" />
                    <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
                      <Sparkles className="h-10 w-10 text-primary" />
                    </div>
                  </div>
                  <div className="max-w-md">
                    <h3 className="text-xl font-bold tracking-tight">Meet Your AI Assistant</h3>
                    <p className="text-sm text-muted-foreground mt-2 px-4">
                      I can help you review test cases, analyze budget usage, and track generation pipeline status. Try one of the suggestions on the right to get started!
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn('flex gap-3', msg.role === 'user' ? 'justify-end' : 'justify-start')}
                  >
                    {msg.role === 'assistant' && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 shadow-sm border border-primary/20">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    <div
                      className={cn(
                        'rounded-2xl px-4 py-3 text-sm shadow-sm',
                        msg.role === 'user'
                          ? 'bg-primary text-primary-foreground max-w-[70%] rounded-tr-none'
                          : 'bg-muted/80 backdrop-blur-sm max-w-[85%] rounded-tl-none border border-border/40'
                      )}
                    >
                      {msg.role === 'assistant' ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : (
                        msg.content
                      )}
                      {msg.role === 'assistant' && (
                        <div className="mt-2 pt-2 border-t border-border/20">
                          <MessageFeedback 
                            messageId={msg.id} 
                            existingRating={msg.feedbackRating}
                            existingComment={msg.feedbackComment}
                          />
                        </div>
                      )}
                    </div>
                    {msg.role === 'user' && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted shadow-sm border">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))
              )}

              {sendMutation.isPending && (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 shadow-sm border border-primary/20">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                  <div className="rounded-2xl bg-muted/80 px-4 py-3 rounded-tl-none border border-border/40">
                    <div className="flex gap-1.5 py-1">
                      <div className="h-2 w-2 animate-bounce rounded-full bg-primary/40" style={{ animationDelay: '0ms' }} />
                      <div className="h-2 w-2 animate-bounce rounded-full bg-primary/40" style={{ animationDelay: '150ms' }} />
                      <div className="h-2 w-2 animate-bounce rounded-full bg-primary/40" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="border-t bg-muted/10 p-4">
              <div className="flex gap-2 max-w-4xl mx-auto w-full">
                <div className="relative flex-1">
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a message..."
                    rows={1}
                    maxLength={4000}
                    className="w-full resize-none rounded-xl border border-border/50 bg-background px-4 py-3 pr-20 text-sm shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                  />
                  <div className="absolute right-3 bottom-2.5 flex items-center gap-2">
                    <span className={cn(
                      'text-[10px] font-medium tabular-nums px-1.5 py-0.5 rounded-md bg-muted',
                      input.length > 3500 ? 'text-amber-500' : 'text-muted-foreground/60'
                    )}>
                      {input.length}/4000
                    </span>
                  </div>
                </div>
                <Button 
                  onClick={handleSend} 
                  disabled={!input.trim() || sendMutation.isPending} 
                  size="icon"
                  className="h-[46px] w-[46px] rounded-xl shadow-md active:scale-95 transition-transform"
                >
                  <Send className={cn("h-5 w-5", sendMutation.isPending && "animate-pulse")} />
                </Button>
              </div>
            </div>
          </Card>

          {/* 3. Right Sidebar: Quick Actions & Help */}
          <Card className="w-72 shrink-0 flex flex-col overflow-hidden border-border/50 bg-muted/10">
            <div className="p-3 border-b bg-muted/30">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Quick Actions
              </h3>
            </div>
            <div className="p-4 space-y-6 flex-1 overflow-y-auto">
              {/* Suggested Prompts Section */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3 px-1">
                  Try Asking
                </p>
                <div className="grid gap-2">
                  {suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => setInput(prompt)}
                      className="group text-left p-3 rounded-lg border border-border/40 bg-card hover:bg-primary/5 hover:border-primary/30 transition-all duration-200"
                    >
                      <p className="text-xs font-medium leading-tight group-hover:text-primary transition-colors">{prompt}</p>
                      <p className="text-[10px] text-muted-foreground mt-1.5 flex items-center gap-1">
                         Click to use <Send className="h-2.5 w-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Application Knowledge Placeholder */}
              <div className="pt-4 border-t border-border/40">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3 px-1">
                  Knowledge Base
                </p>
                <Card className="p-3 bg-primary/5 border-primary/10">
                  <h4 className="text-xs font-semibold text-primary">System Info</h4>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                    Connected to Jira: <strong>REQF</strong><br/>
                    Model: <strong>GPT-4o-mini</strong><br/>
                    Latency: <strong>Healthy</strong>
                  </p>
                </Card>
              </div>

              <div className="mt-auto pt-6">
                <div className="rounded-lg bg-gradient-to-br from-primary/10 to-transparent p-4 border border-primary/10">
                  <h4 className="text-xs font-bold">Need Help?</h4>
                  <p className="text-[11px] text-muted-foreground mt-2">
                    Check out the documentation or ask the AI for a system overview.
                  </p>
                  <Button variant="link" size="sm" className="h-auto p-0 mt-2 text-[11px] font-semibold text-primary">
                    View Docs →
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
