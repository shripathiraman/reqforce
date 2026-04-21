/**
 * Ticket Detail Drawer — Display Jira ticket details in a slide-over sheet
 */

import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Copy,
  Play,
  RefreshCw,
  User,
  Tag,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Paperclip,
  MessageSquare,
  Check,
  AlertCircle,
  Loader2,
  FileText,
  X,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { Skeleton } from '@/components/ui/skeleton';
import type { JiraTicket } from '@/types/jira.types';
import { useTestCases } from '@/hooks/useTestCases';
import { parseADFToText } from '@/utils/parse-adf';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { RequirementScoreBadge } from '@/components/jira/RequirementScoreBadge';
import { RequirementTab } from '@/components/jira/RequirementTab';

interface TicketDetailDrawerProps {
  ticket: JiraTicket | null;
  open: boolean;
  onClose: () => void;
  onQueue?: (ticketId: string) => void;
  isQueuing?: boolean;
  tickets: JiraTicket[];
  onNavigate: (ticketId: string) => void;
  isMobile?: boolean;
}

type ActionState = 'idle' | 'loading' | 'success' | 'error';

function useActionState(initialState: ActionState = 'idle') {
  const [state, setState] = useState<ActionState>(initialState);

  useEffect(() => {
    if (state === 'success' || state === 'error') {
      const timer = setTimeout(() => setState('idle'), 2000);
      return () => clearTimeout(timer);
    }
  }, [state]);

  return [state, setState] as const;
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
      {children}
    </h3>
  );
}

function MetaItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function EmptyValue() {
  return <span className="text-sm text-muted-foreground/60">—</span>;
}

function CollapsibleSection({
  title,
  icon: Icon,
  count,
  children,
  defaultOpen = false,
}: {
  title: string;
  icon: React.ElementType;
  count?: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t pt-4">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        <Icon className="h-3.5 w-3.5" />
        <span>{title}</span>
        {count !== undefined && (
          <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0">{count}</Badge>
        )}
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}

function DrawerSkeleton() {
  return (
    <div className="flex h-full flex-col">
      {/* Header skeleton */}
      <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
        <div className="flex items-center gap-2 px-5 pt-4 pb-2">
          <div className="flex items-center gap-0.5">
            <Skeleton className="h-7 w-7" />
            <Skeleton className="h-7 w-7" />
          </div>
          <Skeleton className="mx-auto h-5 w-32" />
          <Skeleton className="h-7 w-7" />
        </div>
        <div className="flex items-center justify-between px-5 pb-3">
          <Skeleton className="h-6 w-24" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-6 w-20" />
          </div>
        </div>
      </div>
      {/* Body skeleton */}
      <div className="flex-1 space-y-5 px-5 py-5">
        <div>
          <Skeleton className="mb-3 h-3 w-32" />
          <div className="grid grid-cols-2 gap-4 rounded-md border p-3">
            <div><Skeleton className="mb-1 h-3 w-16" /><Skeleton className="h-5 w-20" /></div>
            <div><Skeleton className="mb-1 h-3 w-16" /><Skeleton className="h-5 w-20" /></div>
            <div><Skeleton className="mb-1 h-3 w-16" /><Skeleton className="h-5 w-20" /></div>
            <div><Skeleton className="mb-1 h-3 w-16" /><Skeleton className="h-5 w-20" /></div>
          </div>
        </div>
        <div>
          <Skeleton className="mb-3 h-3 w-24" />
          <div className="grid grid-cols-2 gap-4">
            <div><Skeleton className="mb-1 h-3 w-12" /><Skeleton className="h-5 w-20" /></div>
            <div><Skeleton className="mb-1 h-3 w-12" /><Skeleton className="h-5 w-20" /></div>
            <div><Skeleton className="mb-1 h-3 w-12" /><Skeleton className="h-5 w-20" /></div>
          </div>
        </div>
        <div>
          <Skeleton className="mb-3 h-3 w-16" />
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div><Skeleton className="mb-1 h-3 w-14" /><Skeleton className="h-4 w-24" /></div>
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div><Skeleton className="mb-1 h-3 w-14" /><Skeleton className="h-4 w-24" /></div>
            </div>
          </div>
        </div>
        <div>
          <Skeleton className="mb-3 h-3 w-20" />
          <Skeleton className="h-24 w-full rounded-md" />
        </div>
      </div>
      {/* Footer skeleton */}
      <div className="border-t px-5 py-3">
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
    </div>
  );
}

function TestCasesTab({ ticketKey }: { ticketKey: string }) {
  const { data, isLoading } = useTestCases({ storyKey: ticketKey, pageSize: 50 });
  const testCases = data?.items ?? data?.data ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3 py-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-md border p-3">
            <Skeleton className="mb-2 h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (!testCases.length) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
        <FileText className="h-8 w-8 text-muted-foreground/40" />
        <p className="text-sm font-medium text-muted-foreground">No test cases generated yet</p>
        <p className="text-xs text-muted-foreground/60">Queue this ticket for generation to create test cases.</p>
      </div>
    );
  }

  const typeColors: Record<string, string> = {
    positive: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400',
    negative: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400',
    boundary: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
    edge_case: 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-400',
  };

  return (
    <div className="space-y-2 py-2">
      <p className="text-xs text-muted-foreground">{testCases.length} test case{testCases.length !== 1 ? 's' : ''}</p>
      {testCases.map((tc) => (
        <div key={tc.id} className="rounded-md border p-3 transition-colors hover:bg-muted/50">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium leading-snug">{tc.title}</p>
            <Badge variant="secondary" className={typeColors[tc.type] ?? ''}>
              {tc.type.replace('_', ' ')}
            </Badge>
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
            <span>{tc.steps?.length ?? 0} steps</span>
            <span className="capitalize">{tc.priority} priority</span>
            <span className="capitalize">{tc.status.replace('_', ' ')}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TicketDetailDrawer({
  ticket,
  open,
  onClose,
  onQueue,
  isQueuing = false,
  tickets,
  onNavigate,
  isMobile = false,
}: TicketDetailDrawerProps) {
  const queryClient = useQueryClient();
  const [generateState, setGenerateState] = useActionState();
  const [refreshState, setRefreshState] = useActionState();

  const currentIndex = tickets.findIndex((t) => t.id === ticket?.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < tickets.length - 1;

  const handleCopyKey = () => {
    if (!ticket) return;
    navigator.clipboard.writeText(ticket.jiraKey);
    toast.success('Ticket key copied');
  };

  const handleRefresh = async () => {
    if (!ticket) return;
    setRefreshState('loading');
    try {
      await queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.detail(ticket.id) });
      setRefreshState('success');
      toast.success('Ticket data refreshed');
    } catch {
      setRefreshState('error');
      toast.error('Failed to refresh ticket data');
    }
  };

  const handleGenerate = () => {
    if (!ticket || !onQueue) return;
    setGenerateState('loading');
    onQueue(ticket.id);
  };

  useEffect(() => {
    if (!isQueuing && generateState === 'loading') {
      setGenerateState('success');
    }
  }, [isQueuing, generateState, setGenerateState]);

  const canQueue = ticket
    ? ticket.status === 'ready_for_generation' || ticket.status === 'updated' || ticket.status === 'new'
    : false;

  const comments = ticket?.rawContent?.fields?.comment?.comments as
    | Array<{ author?: { displayName?: string }; created?: string; body?: string }>
    | undefined;

  const attachments = ticket?.rawContent?.fields?.attachment as
    | Array<{ filename?: string; content?: string; size?: number }>
    | undefined;

  const parsedDescription = ticket?.description ? parseADFToText(ticket.description) : '';

  const sheetSide = isMobile ? 'bottom' : 'right';
  const sheetClassName = isMobile
    ? 'flex flex-col overflow-hidden p-0 h-[90vh] w-full rounded-t-xl'
    : 'flex w-full flex-col overflow-hidden p-0 sm:max-w-[520px]';

  return (
    <Sheet open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
      <SheetContent side={sheetSide} className={sheetClassName} hideCloseButton>
        <SheetTitle className="sr-only">
          {ticket ? `${ticket.jiraKey} — ${ticket.summary}` : 'Ticket Details'}
        </SheetTitle>
        {!ticket ? (
          <DrawerSkeleton />
        ) : (
          <>
            <Tabs defaultValue="details" className="flex flex-1 flex-col overflow-hidden">
            {/* ── Sticky Header (3-row zone) ── */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              {/* Row 1: Navigation + Centered Heading + Close */}
              <div className="flex items-center gap-2 px-5 pt-4 pb-2">
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => hasPrev && onNavigate(tickets[currentIndex - 1].id)}
                    disabled={!hasPrev}
                    className="rounded p-1 hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Previous ticket"
                    aria-label="Previous ticket"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => hasNext && onNavigate(tickets[currentIndex + 1].id)}
                    disabled={!hasNext}
                    className="rounded p-1 hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Next ticket"
                    aria-label="Next ticket"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>

                <SheetTitle className="mx-auto text-sm font-bold text-foreground">
                  Jira Ticket Detail
                </SheetTitle>

                <button
                  onClick={onClose}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  aria-label="Close drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Row 2: Key + Status */}
              <div className="flex items-center justify-between px-5 pb-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold bg-muted px-2 py-0.5 rounded">
                    {ticket.jiraKey}
                  </span>
                  <button
                    onClick={handleCopyKey}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    aria-label="Copy ticket key"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge status={ticket.status} />
                  {ticket.priority && <PriorityBadge priority={ticket.priority} />}
                </div>
              </div>

              {/* Row 3: Tabs (bottom-border style) */}
              <TabsList className="mx-5 mb-0 h-auto gap-4 rounded-none border-b-0 bg-transparent p-0">
                <TabsTrigger
                  value="details"
                  className="rounded-none border-b-2 border-transparent px-0 pb-2 pt-0 text-xs font-medium data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                >
                  Details
                </TabsTrigger>
                <TabsTrigger
                  value="requirement"
                  className="rounded-none border-b-2 border-transparent px-0 pb-2 pt-0 text-xs font-medium data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                >
                  <span className="flex items-center gap-1.5">
                    Requirement
                    {ticket.requirementScorePct != null && (
                      <RequirementScoreBadge
                        pct={ticket.requirementScorePct}
                        label={ticket.requirementScoreLabel}
                        className="text-[10px] px-1.5 py-0"
                      />
                    )}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="testcases"
                  className="rounded-none border-b-2 border-transparent px-0 pb-2 pt-0 text-xs font-medium data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                >
                  Test Cases
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ── Scrollable Body ── */}
            {/* Details tab */}
            <TabsContent value="details" className="flex-1 overflow-y-auto px-5 py-5 space-y-6 mt-0">
              {/* Section: Status & Classification */}
              <div>
                <SectionHeading>Status &amp; Classification</SectionHeading>
                <div className="grid grid-cols-2 gap-4 rounded-md border p-3">
                  <MetaItem label="Jira Status">
                    {ticket.jiraStatus ? (
                      <Badge variant="outline" className="text-xs font-medium">{ticket.jiraStatus}</Badge>
                    ) : (
                      <EmptyValue />
                    )}
                  </MetaItem>
                  <MetaItem label="ReqForge Status">
                    <StatusBadge status={ticket.status} />
                  </MetaItem>
                  <MetaItem label="Issue Type">
                    {ticket.issueType ? <p className="text-sm capitalize">{ticket.issueType}</p> : <EmptyValue />}
                  </MetaItem>
                  <MetaItem label="Priority">
                    {ticket.priority ? <PriorityBadge priority={ticket.priority} /> : <EmptyValue />}
                  </MetaItem>
                </div>
              </div>

              {/* Section: Project Info */}
              <div>
                <SectionHeading>Project Info</SectionHeading>
                <div className="grid grid-cols-3 gap-4">
                  <MetaItem label="Project">
                    {ticket.projectKey ? (
                      <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
                        {ticket.projectKey}
                      </span>
                    ) : (
                      <EmptyValue />
                    )}
                  </MetaItem>
                  <MetaItem label="Module">
                    {ticket.module ? <p className="text-sm">{ticket.module}</p> : <EmptyValue />}
                  </MetaItem>
                  <MetaItem label="Story Points">
                    {ticket.storyPoints != null ? (
                      <p className="text-sm font-semibold">{ticket.storyPoints}</p>
                    ) : (
                      <EmptyValue />
                    )}
                  </MetaItem>
                </div>
              </div>

              {/* Section: People */}
              <div>
                <SectionHeading>People</SectionHeading>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                      <User className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Assignee</p>
                      {ticket.assignee ? (
                        <p className="text-sm font-medium">{ticket.assignee}</p>
                      ) : (
                        <p className="text-sm text-muted-foreground/60">Unassigned</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                      <User className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Reporter</p>
                      {ticket.reporter ? (
                        <p className="text-sm font-medium">{ticket.reporter}</p>
                      ) : (
                        <p className="text-sm text-muted-foreground/60">Unknown</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section: Content */}
              <div className="space-y-4">
                <SectionHeading>Content</SectionHeading>

                {/* Description */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Description</p>
                  {parsedDescription ? (
                    <div className="prose prose-sm max-w-none rounded-md bg-muted/50 p-3 text-sm">
                      <p className="whitespace-pre-wrap text-muted-foreground">{parsedDescription}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground/60 italic">No description provided.</p>
                  )}
                </div>

                {/* Acceptance Criteria */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Acceptance Criteria</p>
                  {ticket.acceptanceCriteria && ticket.acceptanceCriteria.length > 0 ? (
                    <ul className="space-y-2">
                      {ticket.acceptanceCriteria.map((criteria, index) => (
                        <li key={index} className="flex gap-2 text-sm">
                          <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-medium text-primary">
                            {index + 1}
                          </span>
                          <span className="text-muted-foreground">{criteria}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground/60 italic">No acceptance criteria defined.</p>
                  )}
                </div>

                {/* Labels */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Labels</p>
                  {ticket.labels && ticket.labels.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {ticket.labels.map((label) => (
                        <Badge key={label} variant="secondary" className="flex items-center gap-1">
                          <Tag className="h-3 w-3" />
                          {label}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground/60 italic">No labels.</p>
                  )}
                </div>
              </div>

              {/* Comments — collapsible */}
              {comments && comments.length > 0 && (
                <CollapsibleSection title="Comments" icon={MessageSquare} count={comments.length}>
                  <div className="space-y-3">
                    {comments.slice(0, 10).map((comment, idx) => (
                      <div key={idx} className="rounded-md border p-3">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-muted">
                            <User className="h-3 w-3" />
                          </div>
                          <span className="font-medium text-foreground">
                            {comment.author?.displayName ?? 'Unknown'}
                          </span>
                          {comment.created && (
                            <span className="ml-auto">
                              {new Date(comment.created).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                          {typeof comment.body === 'string'
                            ? parseADFToText(comment.body)
                            : JSON.stringify(comment.body)}
                        </p>
                      </div>
                    ))}
                  </div>
                </CollapsibleSection>
              )}

              {/* Attachments — collapsible */}
              {attachments && attachments.length > 0 && (
                <CollapsibleSection title="Attachments" icon={Paperclip} count={attachments.length}>
                  <div className="space-y-2">
                    {attachments.map((att, idx) => (
                      <div key={idx} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                        <Paperclip className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                        <span className="flex-1 truncate">{att.filename}</span>
                        {att.size !== undefined && (
                          <span className="text-xs text-muted-foreground">
                            {(att.size / 1024).toFixed(0)} KB
                          </span>
                        )}
                        {att.content && (
                          <a
                            href={att.content}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </CollapsibleSection>
              )}

              {/* Custom Fields */}
              {ticket.customFields && Object.keys(ticket.customFields).length > 0 && (
                <CollapsibleSection title="Custom Fields" icon={Tag}>
                  <div className="space-y-2 rounded-md bg-muted p-3 text-xs">
                    {Object.entries(ticket.customFields).map(([key, value]) => (
                      <div key={key} className="flex justify-between gap-2">
                        <span className="font-semibold">{key}:</span>
                        <span className="text-right">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                </CollapsibleSection>
              )}

              {/* Section: Metadata */}
              <div>
                <SectionHeading>Metadata</SectionHeading>
                <div className="space-y-2 text-xs text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Fetched:</span>
                    <span>{new Date(ticket.fetchedAt).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Updated:</span>
                    <span>{new Date(ticket.updatedAt).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* Requirement tab */}
            <TabsContent value="requirement" className="flex-1 overflow-y-auto px-5 py-4 mt-0">
              <RequirementTab
                ticket={ticket}
                onTicketUpdated={() =>
                  queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.detail(ticket.id) })
                }
              />
            </TabsContent>

            {/* Test Cases tab */}
            <TabsContent value="testcases" className="flex-1 overflow-y-auto px-5 py-4 mt-0">
              <TestCasesTab ticketKey={ticket.jiraKey} />
            </TabsContent>
            </Tabs>

            {/* ── Sticky Footer ── */}
            <div className="sticky bottom-0 z-10 border-t bg-background px-5 py-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                {ticket.externalUrl && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(ticket.externalUrl, '_blank')}
                  >
                    <ExternalLink className="mr-1.5 h-4 w-4" />
                    Open in Jira
                  </Button>
                )}
                {canQueue && onQueue && (
                  <Button
                    onClick={handleGenerate}
                    disabled={generateState === 'loading' || isQueuing}
                    size="sm"
                  >
                    {generateState === 'loading' || isQueuing ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : generateState === 'success' ? (
                      <Check className="mr-1.5 h-4 w-4" />
                    ) : generateState === 'error' ? (
                      <AlertCircle className="mr-1.5 h-4 w-4" />
                    ) : (
                      <Play className="mr-1.5 h-4 w-4" />
                    )}
                    {generateState === 'loading' || isQueuing
                      ? 'Queuing...'
                      : generateState === 'success'
                        ? 'Queued!'
                        : 'Generate Test Cases'}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRefresh}
                  disabled={refreshState === 'loading'}
                  className="ml-auto"
                >
                  {refreshState === 'loading' ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : refreshState === 'success' ? (
                    <Check className="mr-1.5 h-4 w-4" />
                  ) : refreshState === 'error' ? (
                    <AlertCircle className="mr-1.5 h-4 w-4" />
                  ) : (
                    <RefreshCw className="mr-1.5 h-4 w-4" />
                  )}
                  {refreshState === 'loading'
                    ? 'Refreshing...'
                    : refreshState === 'success'
                      ? 'Refreshed!'
                      : 'Refresh Ticket'}
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
