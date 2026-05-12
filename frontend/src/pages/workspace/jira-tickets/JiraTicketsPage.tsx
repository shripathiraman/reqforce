import { useCallback, useMemo, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { ColumnDef, VisibilityState } from '@tanstack/react-table';
import { format, formatDistanceToNow } from 'date-fns';
import {
  AlertTriangle,
  ArrowRight,
  Bug,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Layers,
  ListChecks,
  Play,
  RefreshCw,
  SearchX,
  Sparkles,
  Ticket,
  ClipboardCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/shared/PageContainer';
import { DataTable } from '@/components/shared/DataTable';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { SyncTicketsButton } from '@/components/shared/SyncTicketsButton';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/utils/cn';
import { useJiraTickets, useJiraTicket, useJiraTicketStats, useJiraProjects } from '@/hooks/useJira';
import { useSyncJiraTickets, useProcessJiraTickets, useResyncSelectedTickets } from '@/hooks/useJiraMutations';
import { useGenerationQueueStats, useQueueBatchGeneration, useQueueGeneration } from '@/hooks/useGenerationQueue';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { jiraService } from '@/services';
import { toast } from 'sonner';
import type { JiraTicket, TicketFilters } from '@/types/jira.types';
import { getErrorMessage, getPaginatedItems } from '@/utils/http';
import { TicketDetailDrawer } from './TicketDetailDrawer';
import { JiraBulkActionBar } from './JiraBulkActionBar';
import { AiInsightCard } from './AiInsightCard';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';
import { RequirementScoreBadge } from '@/components/jira/RequirementScoreBadge';
import type { RequirementScoreLabel } from '@/types/jira.types';

const DEFAULT_TEST_CASE_TYPES = ['positive', 'negative', 'boundary', 'edge_case'] as const;
const INSIGHTS_DISMISS_KEY = `jira.smartInsights.dismissed.${new Date().toISOString().slice(0, 10)}`;

interface JiraStatCardProps {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  context?: ReactNode;
  accent?: string;
  subTextClassName?: string;
  isSelected?: boolean;
  onClick?: () => void;
}

function JiraStatCard({
  icon: Icon,
  label,
  value,
  context,
  accent = 'blue',
  subTextClassName,
  isSelected,
  onClick,
}: JiraStatCardProps) {
  const palette: Record<string, { border: string; iconBg: string; iconText: string; ring: string }> = {
    blue: {
      border: 'border-blue-200',
      iconBg: 'bg-blue-50',
      iconText: 'text-blue-600',
      ring: 'ring-blue-100',
    },
    green: {
      border: 'border-emerald-200',
      iconBg: 'bg-emerald-50',
      iconText: 'text-emerald-600',
      ring: 'ring-emerald-100',
    },
    amber: {
      border: 'border-amber-200',
      iconBg: 'bg-amber-50',
      iconText: 'text-amber-600',
      ring: 'ring-amber-100',
    },
    teal: {
      border: 'border-teal-200',
      iconBg: 'bg-teal-50',
      iconText: 'text-teal-600',
      ring: 'ring-teal-100',
    },
    gray: {
      border: 'border-slate-200',
      iconBg: 'bg-slate-50',
      iconText: 'text-slate-600',
      ring: 'ring-slate-100',
    },
  };
  const tone = palette[accent] || palette.blue;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'bg-card border rounded-xl p-4 hover:shadow-sm transition-all text-left w-full',
        isSelected ? `${tone.border} ring-2 ${tone.ring} shadow-sm` : 'border-border hover:border-muted-foreground/30',
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn('p-2.5 rounded-lg flex-shrink-0', tone.iconBg)}>
          <Icon className={cn('h-4 w-4', tone.iconText)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">{label}</p>
          <p className="text-xl font-bold text-foreground">{value}</p>
          {context && <p className={cn('text-xs mt-1 text-muted-foreground', subTextClassName)}>{context}</p>}
        </div>
      </div>
    </button>
  );
}

function IssueTypePill({ issueType }: { issueType: string | undefined }) {
  const normalized = (issueType || 'Task').toLowerCase();
  const map: Record<string, { label: string; icon: ComponentType<{ className?: string }>; className: string }> = {
    story: { label: 'Story', icon: ListChecks, className: 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950' },
    bug: { label: 'Bug', icon: Bug, className: 'text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-950' },
    task: { label: 'Task', icon: CheckCircle2, className: 'text-blue-700 bg-blue-50 dark:text-blue-400 dark:bg-blue-950' },
    epic: { label: 'Epic', icon: Layers, className: 'text-violet-700 bg-violet-50 dark:text-violet-400 dark:bg-violet-950' },
    'sub-task': { label: 'Sub-task', icon: ArrowRight, className: 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950' },
  };
  const config = map[normalized] || map.task;
  const Icon = config.icon;

  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', config.className)}>
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  );
}

export function JiraTicketsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TicketFilters['status']>(undefined);
  const [issueType, setIssueType] = useState<string | undefined>(undefined);
  const [projectKey, setProjectKey] = useState<string | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [selectedTickets, setSelectedTickets] = useState<JiraTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [reqScoreFilter, setReqScoreFilter] = useState<RequirementScoreLabel | ''>('');
  const [showGenerateAllConfirm, setShowGenerateAllConfirm] = useState(false);
  const [isPreparingReadyBatch, setIsPreparingReadyBatch] = useState(false);
  const [insightDismissed, setInsightDismissed] = useState(() => localStorage.getItem(INSIGHTS_DISMISS_KEY) === '1');
  
  const handleProjectChange = useCallback((val: string) => {
    setProjectKey(val || undefined);
    setCurrentPage(1);
    setSelectedTickets([]);
  }, []);

  const handleIssueTypeChange = useCallback((val: string) => {
    setIssueType(val || undefined);
    setCurrentPage(1);
    setSelectedTickets([]);
  }, []);

  const handleStatusChange = useCallback((val: string) => {
    setStatus((val || undefined) as TicketFilters['status']);
    setCurrentPage(1);
    setSelectedTickets([]);
  }, []);

  const handleReqScoreChange = useCallback((val: string) => {
    setReqScoreFilter(val as RequirementScoreLabel | '');
    setCurrentPage(1);
    setSelectedTickets([]);
  }, []);
  const ticketFilters = useMemo<TicketFilters>(() => ({
    page: currentPage,
    pageSize: Math.min(100, Math.max(1, pageSize)),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { status } : {}),
    ...(issueType ? { issueType } : {}),
    ...(projectKey ? { projectKey } : {}),
    ...(reqScoreFilter ? { reqScoreLabel: reqScoreFilter } : {}),
  }), [currentPage, pageSize, search, status, issueType, projectKey, reqScoreFilter]);
  const { data, isLoading, isError, refetch } = useJiraTickets(ticketFilters);
  

  const { data: stats } = useJiraTicketStats();
  const { data: projectsData } = useJiraProjects();
  const { data: detailedTicket } = useJiraTicket(selectedTicketId ?? '', !!selectedTicketId);
  const { data: generationStats } = useGenerationQueueStats();
  const syncMutation = useSyncJiraTickets();
  const { mutate: resyncTickets, isPending: isResyncing } = useResyncSelectedTickets();
  const { mutate: processTickets, isPending: isProcessingTickets } = useProcessJiraTickets();
  const queueGeneration = useQueueGeneration();
  const isQueueing = queueGeneration.isPending;
  const queueBatchGeneration = useQueueBatchGeneration();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const ticketDrawerEnabled = useFeatureFlag('ticket_detail_drawer');
  const bulkOpsEnabled = useFeatureFlag('bulk_operations');
  const aiSuggestionsEnabled = useFeatureFlag('ai_suggestions');

  const tickets = getPaginatedItems(data);
  const totalCount = data?.pagination?.total
    ?? data?.total
    ?? tickets.length;
  const totalPages = data?.pagination?.totalPages
    ?? data?.pages
    ?? Math.max(1, Math.ceil(totalCount / Math.max(pageSize, 1)));

  const hasActiveFilters = !!(search || status || issueType || projectKey || reqScoreFilter);
  const readyCount = stats?.ready ?? 0;

  const clearFilters = useCallback(() => {
    setSearch('');
    setStatus(undefined);
    setIssueType(undefined);
    setProjectKey(undefined);
    setReqScoreFilter('');
    setCurrentPage(1);
    setSelectedTickets([]);
  }, []);

  const fetchAllReadyTicketIds = useCallback(async (): Promise<string[]> => {
    const readyIds: string[] = [];
    const fetchSize = 100;
    let page = 1;

    while (true) {
      const response = await jiraService.getTickets({
        status: 'ready_for_generation',
        page,
        pageSize: fetchSize,
      });
      const pageTickets = getPaginatedItems(response);

      if (pageTickets.length === 0) {
        break;
      }

      readyIds.push(...pageTickets.map((ticket) => ticket.id));

      const responseTotalPages = response.pagination?.totalPages
        ?? response.pages
        ?? Math.max(1, Math.ceil((response.pagination?.total ?? response.total ?? readyIds.length) / fetchSize));

      if (page >= responseTotalPages) {
        break;
      }

      page += 1;
    }

    return Array.from(new Set(readyIds));
  }, []);

  const queueTickets = useCallback((ticketIds: string[]) => {
    queueGeneration.mutate(
      {
        ticketIds,
        options: {
          testCaseTypes: [...DEFAULT_TEST_CASE_TYPES],
          priority: 'normal',
        },
      },
      {
        onSuccess: () => {
          toast.success(ticketIds.length > 1 ? 'Generation jobs queued' : 'Generation job queued');
          setSelectedTickets([]);
        },
        onError: (error: unknown) => {
          toast.error(getErrorMessage(error, 'Failed to queue generation'));
        },
      },
    );
  }, [queueGeneration]);

  const lastSyncedAt = stats?.lastSyncedAt ? new Date(stats.lastSyncedAt) : null;
  const lastSyncedText = lastSyncedAt ? formatDistanceToNow(lastSyncedAt, { addSuffix: true }) : 'Never';
  const syncAgeHours = lastSyncedAt ? (Date.now() - lastSyncedAt.getTime()) / (1000 * 60 * 60) : Infinity;

  const lastSyncContextClass = syncAgeHours < 1
    ? 'text-emerald-600'
    : syncAgeHours > 24 && syncAgeHours <= 168
      ? 'text-amber-600'
      : syncAgeHours > 168
        ? 'text-red-600'
        : 'text-muted-foreground';

  const lastSyncContext = syncAgeHours > 168
    ? 'last Jira sync • stale'
    : syncAgeHours > 24
      ? 'last Jira sync • warning'
      : 'last Jira sync';

  const priorityMissingCount = useMemo(
    () => tickets.filter((ticket) => !ticket.priority || ticket.priority.trim().length === 0).length,
    [tickets],
  );
  const moduleMissingCount = useMemo(
    () => tickets.filter((ticket) => !ticket.module || ticket.module.trim().length === 0).length,
    [tickets],
  );

  const activeGenerationJobs = generationStats?.activeJobs ?? 0;

  const activeInsight = useMemo(() => {
    if (readyCount > 0 && activeGenerationJobs === 0) {
      return {
        icon: Sparkles,
        title: `${readyCount} tickets are ready for test case generation. Click Generate on any ticket or select multiple to batch generate.`,
        cta: 'Generate All Ready Tickets',
        onClick: () => setShowGenerateAllConfirm(true),
      };
    }

    if (syncAgeHours > 24 && Number.isFinite(syncAgeHours)) {
      return {
        icon: RefreshCw,
        title: `Your Jira tickets were last synced ${lastSyncedText}. Sync now to get the latest tickets from your Jira project.`,
        cta: 'Sync Now',
        onClick: () => syncMutation.mutate(),
      };
    }

    if (tickets.length > 0 && priorityMissingCount === tickets.length) {
      return {
        icon: AlertTriangle,
        title: 'Priority data is missing for all tickets. Ensure your Jira API token has access to the priority field, or check your Jira Configuration.',
        cta: 'Check Jira Config',
        onClick: () => navigate('/admin/jira'),
      };
    }

    if (tickets.length > 0 && moduleMissingCount / tickets.length > 0.5) {
      return {
        icon: Layers,
        title: `Module mapping is incomplete for ${moduleMissingCount} of ${tickets.length} tickets. Consider mapping Jira components to modules in Jira Configuration.`,
        cta: 'Configure Modules',
        onClick: () => navigate('/admin/jira'),
      };
    }

    return null;
  }, [
    activeGenerationJobs,
    moduleMissingCount,
    navigate,
    priorityMissingCount,
    readyCount,
    syncAgeHours,
    syncMutation,
    tickets.length,
    lastSyncedText,
  ]);

  const handleGenerateAllReady = useCallback(async () => {
    setIsPreparingReadyBatch(true);

    try {
      const allReadyTicketIds = await fetchAllReadyTicketIds();

      if (allReadyTicketIds.length === 0) {
        toast.info('No Ready tickets available for batch generation');
        setShowGenerateAllConfirm(false);
        return;
      }

      queueBatchGeneration.mutate(
        {
          ticketIds: allReadyTicketIds,
          options: {
            testCaseTypes: [...DEFAULT_TEST_CASE_TYPES],
            priority: 'normal',
          },
        },
        {
          onSuccess: (result) => {
            const queued = result?.queued ?? allReadyTicketIds.length;
            toast.success(`${queued} generation jobs queued successfully`);
            setShowGenerateAllConfirm(false);
            setTimeout(() => navigate('/generation-queue'), 2000);
          },
          onError: (error: unknown) => {
            toast.error(getErrorMessage(error, 'Failed to queue batch generation'));
          },
        },
      );
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to load Ready tickets for batch generation'));
    } finally {
      setIsPreparingReadyBatch(false);
    }
  }, [fetchAllReadyTicketIds, navigate, queueBatchGeneration]);

  const columnVisibility: VisibilityState = useMemo(() => {
    if (isMobile) {
      return { module: false, fetchedAt: false, reqScore: false };
    }
    return {};
  }, [isMobile]);

  const columns = useMemo<ColumnDef<JiraTicket, unknown>[]>(() => [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
          aria-label="Select all"
        />
      ),
      size: 48,
      enableSorting: false,
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(v) => row.toggleSelected(!!v)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Select ${row.original.jiraKey}`}
        />
      ),
    },
    {
      accessorKey: 'jiraKey',
      header: 'Key',
      size: 110,
      cell: ({ row }) => (
        <button
          onClick={(event) => {
            event.stopPropagation();
            setSelectedTicketId(row.original.id);
          }}
          className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          {row.original.jiraKey}
        </button>
      ),
    },
    { accessorKey: 'summary', header: 'Summary', size: 280, minSize: 200 },
    {
      accessorKey: 'projectKey',
      header: 'Project',
      size: 120,
      cell: ({ getValue }) => {
        const val = getValue() as string;
        return val ? (
          <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{val}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      accessorKey: 'module',
      header: 'Module',
      size: 140,
      cell: ({ getValue }) => {
        const val = getValue() as string;
        return val ? <span className="text-sm">{val}</span> : <span className="italic text-muted-foreground">Unassigned</span>;
      },
    },
    {
      accessorKey: 'issueType',
      header: 'Issue Type',
      size: 140,
      cell: ({ getValue }) => <IssueTypePill issueType={getValue() as string} />,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      size: 130,
      cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
    },
    {
      accessorKey: 'priority',
      header: 'Priority',
      size: 100,
      cell: ({ getValue }) => {
        const val = getValue() as string;
        return <PriorityBadge priority={val || 'none'} />;
      },
    },
    {
      id: 'reqScore',
      header: 'Req. Score',
      size: 150,
      enableSorting: false,
      accessorFn: (row) => row.requirementScorePct,
      cell: ({ row }) => (
        <RequirementScoreBadge
          score={row.original.requirementScore}
          pct={row.original.requirementScorePct}
          label={row.original.requirementScoreLabel}
          onClick={() => setSelectedTicketId(row.original.id)}
        />
      ),
    },
    {
      accessorKey: 'fetchedAt',
      header: 'Last Synced',
      size: 120,
      cell: ({ getValue }) => {
        const value = getValue() as string;
        return value ? (
          <span
            className="text-xs text-muted-foreground"
            title={format(new Date(value), 'yyyy-MM-dd HH:mm:ss')}
          >
            {formatDistanceToNow(new Date(value), { addSuffix: true })}
          </span>
        ) : (
          <span className="text-muted-foreground">Never</span>
        );
      },
    },
    {
      id: 'actions',
      header: 'Actions',
      size: 140,
      enableSorting: false,
      cell: ({ row }) => {
        const ticket = row.original;
        const score = ticket.requirementScorePct ?? 0;
        const isUnscored = ticket.requirementScore === null;
        
        return (
          <div className="flex items-center gap-1">
            {isUnscored ? (
              <Button
                size="sm"
                variant="outline"
                className="text-blue-600 border-blue-200 hover:bg-blue-50 dark:text-blue-400 dark:border-blue-800 dark:hover:bg-blue-950"
                onClick={(event) => {
                  event.stopPropagation();
                  processTickets([ticket.id]);
                }}
                disabled={isProcessingTickets}
              >
                <RefreshCw className="mr-1 h-3.5 w-3.5" /> Process
              </Button>
            ) : score >= 80 ? (
              <Button
                size="sm"
                variant="default"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={(event) => {
                  event.stopPropagation();
                  queueTickets([ticket.id]);
                }}
                disabled={isQueueing}
              >
                <Play className="mr-1 h-3.5 w-3.5" /> Auto-Generate
              </Button>
            ) : score >= 60 ? (
              <Button
                size="sm"
                variant="outline"
                className="text-amber-600 border-amber-200 hover:bg-amber-50 dark:text-amber-400 dark:border-amber-800 dark:hover:bg-amber-950"
                onClick={(event) => {
                  event.stopPropagation();
                  processTickets([ticket.id]);
                }}
                disabled={isProcessingTickets}
              >
                <ClipboardCheck className="mr-1 h-3.5 w-3.5" /> Request Review
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="text-red-600 border-red-200 opacity-70 dark:text-red-400 dark:border-red-800"
                disabled
              >
                Fix Requirement
              </Button>
            )}

            {ticket.externalUrl && (
              <a
                href={ticket.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={(event) => event.stopPropagation()}
                aria-label="Open in Jira"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        );
      },
    },
  ], [isProcessingTickets, isQueueing, processTickets, queueTickets]);

  const handleSearch = useCallback((search: string) => {
    setSearch(search);
    setCurrentPage(1);
    setSelectedTickets([]);
  }, []);

  return (
    <PageContainer
      title="Requirements"
      description="Browse synced Jira tickets and queue test case generation."
      actions={
        <div className="flex items-center gap-2">
          <SyncTicketsButton onClick={() => syncMutation.mutate()} isPending={syncMutation.isPending} />
          <Button
            size="sm"
            onClick={() => setShowGenerateAllConfirm(true)}
              disabled={readyCount === 0 || queueBatchGeneration.isPending || isPreparingReadyBatch}
          >
            <Play className="mr-1.5 h-4 w-4" />
            Generate All Ready ({readyCount})
          </Button>
        </div>
      }
    >
      <ErrorBoundary>
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <JiraStatCard
              icon={Ticket}
              label="Total Tickets"
              value={stats?.total ?? tickets.length}
              context="synced tickets"
              accent="blue"
              isSelected={!status}
              onClick={clearFilters}
            />
            <JiraStatCard
              icon={Play}
              label="Ready To Generate"
              value={stats?.ready ?? 0}
              context="ready to generate"
              accent="green"
              isSelected={status === 'ready_for_generation'}
              onClick={() => {
                setStatus('ready_for_generation');
                setCurrentPage(1);
                setSelectedTickets([]);
              }}
            />
            <JiraStatCard
              icon={Clock3}
              label="New / Pending"
              value={stats?.new ?? 0}
              context="pending review"
              accent="amber"
              isSelected={status === 'new'}
              onClick={() => {
                setStatus('new');
                setCurrentPage(1);
                setSelectedTickets([]);
              }}
            />
            <JiraStatCard
              icon={CheckCircle2}
              label="Generated"
              value={stats?.generated ?? 0}
              context="test cases generated"
              accent="teal"
              isSelected={status === 'generated'}
              onClick={() => {
                setStatus('generated');
                setCurrentPage(1);
                setSelectedTickets([]);
              }}
            />
            <JiraStatCard
              icon={RefreshCw}
              label="Last Synced"
              value={lastSyncedText}
              context={(
                <span className="inline-flex items-center gap-1">
                  {syncAgeHours > 24 && <span className={cn('inline-block h-1.5 w-1.5 rounded-full', syncAgeHours > 168 ? 'bg-red-500' : 'bg-amber-500')} />}
                  {lastSyncContext}
                </span>
              )}
              accent="gray"
              subTextClassName={cn('inline-flex items-center gap-1', lastSyncContextClass)}
              onClick={() => syncMutation.mutate()}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 rounded-xl border bg-card px-4 py-4 shadow-sm">
              <div className="overflow-x-auto">
              <div className="flex flex-nowrap min-w-max items-center gap-2 text-sm">
                {[
                  { label: 'New', count: stats?.new ?? 0, tone: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950 dark:text-sky-400 dark:border-sky-800' },
                  { label: 'Ready', count: stats?.ready ?? 0, tone: 'bg-lime-50 text-lime-700 border-lime-200 dark:bg-lime-950 dark:text-lime-400 dark:border-lime-800' },
                  { label: 'In Progress', count: stats?.inProgress ?? 0, tone: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-400 dark:border-indigo-800' },
                  { label: 'Generated', count: stats?.generated ?? 0, tone: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800' },
                  { label: 'Approved', count: 0, tone: 'bg-muted text-muted-foreground border-border' },
                ].map((stage, index, arr) => {
                  const percent = totalCount > 0 ? Math.round((stage.count / totalCount) * 100) : 0;
                  const active = stage.count > 0;
                  return (
                    <div key={stage.label} className="flex items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium',
                          active ? stage.tone : 'bg-muted text-muted-foreground/60 border-border',
                        )}
                      >
                        {stage.label}: {stage.count} ({percent}%)
                      </span>
                      {index < arr.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
                    </div>
                  );
                })}
              </div>
              </div>
              <div className="mt-3">
                <div className="flex justify-between items-end mb-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Progress: <span className="text-foreground">{stats?.ready ?? 0}</span> of {totalCount} tickets ready
                  </p>
                  <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-wider">
                    {totalCount > 0 ? Math.round(((stats?.ready ?? 0) / totalCount) * 100) : 0}% Complete
                  </p>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-lime-500 shadow-[0_0_8px_rgba(132,204,22,0.3)] transition-all duration-500"
                    style={{ width: `${totalCount > 0 ? Math.round(((stats?.ready ?? 0) / totalCount) * 100) : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {aiSuggestionsEnabled && !insightDismissed && (
              <AiInsightCard
                insight={activeInsight}
                className="lg:col-span-1 h-full shadow-sm"
                onDismiss={() => {
                  localStorage.setItem(INSIGHTS_DISMISS_KEY, '1');
                  setInsightDismissed(true);
                }}
              />
            )}
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center justify-between w-full">
            <div className="flex-1 min-w-0 max-w-2xl">
              <SearchInput
                placeholder="Search tickets by key or summary..."
                value={search}
                onSearch={handleSearch}
                className="w-full"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                value={projectKey ?? ''}
                onValueChange={handleProjectChange}
                placeholder="All Projects"
                options={[
                  { value: '', label: 'All Projects' },
                  ...(Array.isArray(projectsData) ? projectsData : []).map((p) => ({
                    value: p.projectKey,
                    label: `${p.projectKey} — ${p.projectName}`,
                  })),
                ]}
              />
              <FilterSelect
                value={issueType ?? ''}
                onValueChange={handleIssueTypeChange}
                placeholder="All Issue Types"
                options={[
                  { value: '', label: 'All Issue Types' },
                  { value: 'Story', label: 'Story' },
                  { value: 'Task', label: 'Task' },
                  { value: 'Bug', label: 'Bug' },
                  { value: 'Epic', label: 'Epic' },
                  { value: 'Sub-task', label: 'Sub-task' },
                ]}
              />
              <FilterSelect
                value={status ?? ''}
                onValueChange={handleStatusChange}
                placeholder="All Statuses"
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'ready_for_parsing', label: 'Ready for Parsing' },
                  { value: 'parsing', label: 'Parsing' },
                  { value: 'scoring', label: 'Scoring' },
                  { value: 'review_required', label: 'Review Required' },
                  { value: 'generation_queued', label: 'Gen Queued' },
                  { value: 'generating', label: 'Generating' },
                  { value: 'generated', label: 'Generated' },
                  { value: 'rejected', label: 'Rejected' },
                  { value: 'needs_fix', label: 'Needs Fix' },
                  { value: 'reprocessing_required', label: 'Reprocessing' },
                  { value: 'cancelled', label: 'Cancelled' },
                ]}
              />
              <FilterSelect
                value={reqScoreFilter}
                onValueChange={handleReqScoreChange}
                placeholder="All Req. Scores"
                options={[
                  { value: '', label: 'All Req. Scores' },
                  { value: 'Auto-Generate Ready', label: 'Auto-Generate Ready' },
                  { value: 'Needs Improvement', label: 'Needs Improvement' },
                  { value: 'Poor', label: 'Poor' },
                  { value: 'Unscored', label: 'Unscored' },
                ]}
              />
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          {/* Error State */}
          {isError ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-8 text-center">
              <AlertTriangle className="h-10 w-10 text-destructive" />
              <h3 className="text-lg font-semibold">Failed to load tickets</h3>
              <p className="text-sm text-muted-foreground">Something went wrong while fetching Jira tickets.</p>
              <Button onClick={() => refetch()} variant="outline" size="sm">
                <RefreshCw className="mr-1.5 h-4 w-4" /> Retry
              </Button>
            </div>
          ) : !isLoading && tickets.length === 0 ? (
            hasActiveFilters ? (
              <EmptyState
                icon={SearchX}
                title="No tickets match your filters"
                description="Try adjusting your search or status filter."
                action={
                  <Button onClick={clearFilters} variant="outline" size="sm">
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No tickets found"
                description="Sync your Jira projects to fetch stories ready for generation."
                action={
                  <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
                    Sync Now
                  </Button>
                }
              />
            )
          ) : (
            <div className="overflow-x-auto">
              <DataTable
                columns={columns}
                data={tickets}
                isLoading={isLoading}
                enableRowSelection
                onSelectionChange={(rows) => setSelectedTickets(rows as JiraTicket[])}
                columnVisibility={columnVisibility}
                manualPagination
                currentPage={currentPage}
                pageSize={pageSize}
                totalCount={totalCount}
                totalPages={totalPages}
                selectionTotalCount={totalCount}
                onPageChange={(page) => {
                  setCurrentPage(page);
                  setSelectedTickets([]);
                }}
                onPageSizeChange={(size) => {
                  setPageSize(Math.min(100, Math.max(1, size)));
                  setCurrentPage(1);
                  setSelectedTickets([]);
                }}
              />
            </div>
          )}
        </div>
      </ErrorBoundary>

      <TicketDetailDrawer
        ticket={detailedTicket ?? null}
        open={ticketDrawerEnabled && !!selectedTicketId}
        onClose={() => setSelectedTicketId(null)}
        onQueue={(ticketId) => queueTickets([ticketId])}
        isQueuing={isQueueing}
        tickets={tickets}
        onNavigate={(id) => setSelectedTicketId(id)}
        isMobile={isMobile}
      />

      {/* Floating Bulk Action Bar */}
      {bulkOpsEnabled && selectedTickets.length > 0 && (
        <JiraBulkActionBar
          selectedCount={selectedTickets.length}
          isMutating={isProcessingTickets || isQueueing || isResyncing}
          onGenerate={() => processTickets(selectedTickets.map((t) => t.id))}
          onResync={() => {
            resyncTickets(selectedTickets.map((t) => t.id), {
              onSuccess: () => setSelectedTickets([]),
            });
          }}
          onClearSelection={() => setSelectedTickets([])}
        />
      )}

      <ConfirmDialog
        open={showGenerateAllConfirm}
        onOpenChange={setShowGenerateAllConfirm}
        title={`Generate test cases for all ${readyCount} Ready tickets?`}
        description={`This will queue ${readyCount} generation jobs. Estimated time: 2-3 minutes.`}
        confirmLabel={`Generate All (${readyCount})`}
        onConfirm={handleGenerateAllReady}
        loading={queueBatchGeneration.isPending || isPreparingReadyBatch}
      />
    </PageContainer>
  );
}
