import React, { useState, useMemo } from 'react';
import { format } from 'date-fns';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import {
  Shield,
  Activity,
  Users,
  Settings2,
  Search,
  X,
  Eye,
  Loader2,
  FileText,
  Copy,
  Check,
} from 'lucide-react';
import { parseADFToText } from '@/utils/parse-adf';
import { DataTable } from '@/components/shared/DataTable';
import { AuditDetailDrawer } from './AuditDetailDrawer';
import { PageContainer } from '@/components/shared/PageContainer';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { useAuditLogs, useAuditStats } from '@/hooks/useAudit';
import type {
  AuditLog,
  AuditFilters,
  AuditActionType,
  AuditEntityType,
} from '@/types/audit.types';

// ─── Constants ───────────────────────────────────────────
const ACTION_TYPES: { value: AuditActionType; label: string }[] = [
  { value: 'login', label: 'Login' },
  { value: 'generate', label: 'Generate' },
  { value: 'approve', label: 'Approve' },
  { value: 'reject', label: 'Reject' },
  { value: 'edit', label: 'Edit' },
  { value: 'regenerate', label: 'Regenerate' },
  { value: 'export', label: 'Export' },
  { value: 'config_change', label: 'Config Change' },
  { value: 'user_create', label: 'User Create' },
  { value: 'user_update', label: 'User Update' },
  { value: 'parse', label: 'Parse' },
];

const ENTITY_TYPES: { value: AuditEntityType; label: string }[] = [
  { value: 'test_case', label: 'Test Case' },
  { value: 'test_step', label: 'Test Step' },
  { value: 'jira_ticket', label: 'Jira Ticket' },
  { value: 'user', label: 'User' },
  { value: 'settings', label: 'Settings' },
  { value: 'export', label: 'Export' },
];

const USER_ROLES = [
  { value: 'admin', label: 'Admin' },
  { value: 'qa_lead', label: 'QA Lead' },
  { value: 'qa_tester', label: 'QA Tester' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

// ─── Badge styling helpers ───────────────────────────────
function getActionBadge(action: AuditActionType) {
  const map: Record<string, { label: string; className: string }> = {
    login: { label: 'Login', className: 'bg-blue-500/10 text-blue-700 dark:text-blue-400' },
    generate: { label: 'Generate', className: 'bg-violet-500/10 text-violet-700 dark:text-violet-400' },
    approve: { label: 'Approve', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
    reject: { label: 'Reject', className: 'bg-red-500/10 text-red-700 dark:text-red-400' },
    edit: { label: 'Edit', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
    regenerate: { label: 'Regenerate', className: 'bg-purple-500/10 text-purple-700 dark:text-purple-400' },
    export: { label: 'Export', className: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400' },
    config_change: { label: 'Config', className: 'bg-orange-500/10 text-orange-700 dark:text-orange-400' },
    user_create: { label: 'User Create', className: 'bg-teal-500/10 text-teal-700 dark:text-teal-400' },
    user_update: { label: 'User Update', className: 'bg-sky-500/10 text-sky-700 dark:text-sky-400' },
    parse: { label: 'Parse', className: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400' },
  };
  return map[action] || { label: action, className: 'bg-muted text-muted-foreground' };
}

function getEntityBadge(entity: AuditEntityType) {
  const map: Record<string, { label: string; className: string }> = {
    test_case: { label: 'Test Case', className: 'border-violet-300 text-violet-700 dark:border-violet-700 dark:text-violet-400' },
    test_step: { label: 'Test Step', className: 'border-purple-300 text-purple-700 dark:border-purple-700 dark:text-purple-400' },
    jira_ticket: { label: 'Jira Ticket', className: 'border-blue-300 text-blue-700 dark:border-blue-700 dark:text-blue-400' },
    user: { label: 'User', className: 'border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-400' },
    settings: { label: 'Settings', className: 'border-orange-300 text-orange-700 dark:border-orange-700 dark:text-orange-400' },
    export: { label: 'Export', className: 'border-cyan-300 text-cyan-700 dark:border-cyan-700 dark:text-cyan-400' },
  };
  return map[entity] || { label: entity, className: 'border-muted text-muted-foreground' };
}

function getRoleBadge(role: string) {
  const map: Record<string, string> = {
    admin: 'bg-red-500/10 text-red-700 dark:text-red-400',
    qa_lead: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
    qa_tester: 'bg-slate-500/10 text-slate-700 dark:text-slate-400',
  };
  return map[role] || 'bg-muted text-muted-foreground';
}

// ─── Stat Cards ──────────────────────────────────────────
function StatsCards({ onFilter }: { onFilter: (f: Partial<AuditFilters>) => void }) {
  const { data: stats, isLoading } = useAuditStats();
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const cards = [
    {
      label: 'Total Logs',
      value: stats?.totalLogs ?? '—',
      icon: FileText,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      label: "Today's Activity",
      value: stats?.todayActivity ?? '—',
      icon: Activity,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'Config Changes Today',
      value: stats?.configChangesToday ?? '—',
      icon: Settings2,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-500/10',
    },
    {
      label: 'Unique Users',
      value: stats?.uniqueUsers ?? '—',
      icon: Users,
      color: 'text-violet-600 dark:text-violet-400',
      bg: 'bg-violet-500/10',
    },
  ];

  const handleCardClick = (label: string) => {
    if (label === 'Total Logs') {
      onFilter({
        actionType: undefined,
        entityType: undefined,
        userRole: undefined,
        search: undefined,
        startDate: undefined,
        endDate: undefined,
        page: 1,
      });
    } else if (label === "Today's Activity") {
      onFilter({ startDate: todayStr, endDate: todayStr, page: 1 });
    } else if (label === 'Config Changes Today') {
      onFilter({ actionType: 'config_change', startDate: todayStr, endDate: todayStr, page: 1 });
    } else if (label === 'Unique Users') {
      onFilter({ startDate: todayStr, endDate: todayStr, page: 1 });
    }
  };

  return (
    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <Card
          key={c.label}
          className="border-border/50 hover:border-primary/30 transition-all cursor-pointer group"
          onClick={() => handleCardClick(c.label)}
        >
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg transition-transform group-hover:scale-110', c.bg)}>
                <c.icon className={cn('h-5 w-5', c.color)} />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground truncate">{c.label}</p>
                <p className="text-xl font-bold tabular-nums">
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : c.value.toLocaleString()}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── Filters ─────────────────────────────────────────────
function AuditFiltersBar({
  filters,
  onChange,
}: {
  filters: AuditFilters;
  onChange: (f: Partial<AuditFilters>) => void;
}) {
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const hasActiveFilters =
    filters.actionType || filters.entityType || filters.userRole || filters.search || filters.startDate || filters.endDate;

  return (
    <Card className="border-border/50">
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by user, entity, IP…"
              className="pl-9 h-9"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onChange({ search: searchInput || undefined, page: 1 })}
            />
          </div>

          {/* Action Type */}
          <Select
            value={filters.actionType || '_all'}
            onValueChange={(v) => onChange({ actionType: v === '_all' ? undefined : (v as AuditActionType), page: 1 })}
          >
            <SelectTrigger className="w-[150px] h-9">
              <SelectValue placeholder="Action Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">All Actions</SelectItem>
              {ACTION_TYPES.map((a) => (
                <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Entity Type */}
          <Select
            value={filters.entityType || '_all'}
            onValueChange={(v) => onChange({ entityType: v === '_all' ? undefined : (v as AuditEntityType), page: 1 })}
          >
            <SelectTrigger className="w-[150px] h-9">
              <SelectValue placeholder="Entity Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">All Entities</SelectItem>
              {ENTITY_TYPES.map((e) => (
                <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* User Role */}
          <Select
            value={filters.userRole || '_all'}
            onValueChange={(v) => onChange({ userRole: v === '_all' ? undefined : v, page: 1 })}
          >
            <SelectTrigger className="w-[130px] h-9">
              <SelectValue placeholder="Role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">All Roles</SelectItem>
              {USER_ROLES.map((r) => (
                <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Date Range */}
          <Input
            type="date"
            className="w-[140px] h-9"
            value={filters.startDate || ''}
            onChange={(e) => onChange({ startDate: e.target.value || undefined, page: 1 })}
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            className="w-[140px] h-9"
            value={filters.endDate || ''}
            onChange={(e) => onChange({ endDate: e.target.value || undefined, page: 1 })}
          />

          {/* Clear */}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9"
              onClick={() => {
                setSearchInput('');
                onChange({
                  actionType: undefined,
                  entityType: undefined,
                  userRole: undefined,
                  search: undefined,
                  startDate: undefined,
                  endDate: undefined,
                  page: 1,
                });
              }}
            >
              <X className="mr-1 h-3.5 w-3.5" /> Clear
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Snapshot Diff ───────────────────────────────────────
function SnapshotValue({
  value,
  type,
  changed,
}: {
  value: unknown;
  type: 'before' | 'after';
  changed: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const { displayNode, rawString } = useMemo(() => {
    if (value === undefined || value === null) {
      return { 
        displayNode: <span className="italic text-muted-foreground/50">—</span>, 
        rawString: '' 
      };
    }

    let processedValue = value;

    // 1. Try to parse as JSON if it's a string
    if (typeof value === 'string' && (value.trim().startsWith('{') || value.trim().startsWith('['))) {
      try {
        const parsed = JSON.parse(value);
        if (typeof parsed === 'object' && parsed !== null) {
          processedValue = parsed;
        }
      } catch {
        // Not valid JSON, keep as string
      }
    }

    // 2. If it's a string, check if it contains ADF pattern
    if (typeof processedValue === 'string' && processedValue.includes('{"type":')) {
      const parsedAdf = parseADFToText(processedValue);
      if (parsedAdf !== processedValue) {
        return { 
          displayNode: <div className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed">{parsedAdf}</div>, 
          rawString: parsedAdf 
        };
      }
    }

    // 3. Render objects/arrays as a friendly list
    if (typeof processedValue === 'object' && processedValue !== null) {
      const renderStructured = (obj: any, depth = 0): React.ReactNode => {
        if (obj === null || obj === undefined) return <span className="italic text-muted-foreground/50">—</span>;
        if (typeof obj !== 'object') return <span className="break-all font-sans">{String(obj)}</span>;

        if (Array.isArray(obj)) {
          if (obj.length === 0) return <span className="text-muted-foreground/40 italic">empty list</span>;
          return (
            <div className="space-y-3 mt-2">
              {obj.map((item, i) => (
                <div key={i} className="rounded-md border bg-muted/30 p-3 relative shadow-sm">
                  <div className="absolute -top-2.5 -left-2.5 bg-primary text-primary-foreground rounded-full h-5 w-5 flex items-center justify-center text-[9px] font-bold shadow-sm ring-2 ring-background">
                    {i + 1}
                  </div>
                  {renderStructured(item, depth + 1)}
                </div>
              ))}
            </div>
          );
        }

        const entries = Object.entries(obj);
        if (entries.length === 0) return <span className="text-muted-foreground/40 italic">empty object</span>;

        return (
          <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 py-1">
            {entries.map(([k, v]) => (
              <React.Fragment key={k}>
                <span className="text-[9px] font-bold text-muted-foreground/80 uppercase tracking-tight self-start pt-1 font-sans min-w-[60px]">
                  {k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim()}
                </span>
                <div className="text-[11px] text-foreground font-medium leading-snug">
                  {typeof v === 'object' && v !== null ? (
                    renderStructured(v, depth + 1)
                  ) : (
                    <span className="break-all font-sans">{String(v)}</span>
                  )}
                </div>
              </React.Fragment>
            ))}
          </div>
        );
      };

      return { 
        displayNode: <div className="py-1">{renderStructured(processedValue)}</div>, 
        rawString: JSON.stringify(processedValue, null, 2) 
      };
    }

    return { 
      displayNode: <div className="break-all font-sans text-[11px] font-medium">{String(processedValue)}</div>, 
      rawString: String(processedValue) 
    };
  }, [value]);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(rawString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group/value w-full min-h-[1.5rem]">
      <div
        className={cn(
          'transition-colors',
          changed
            ? type === 'before'
              ? 'text-red-600 dark:text-red-400'
              : 'text-emerald-600 dark:text-emerald-400'
            : 'text-muted-foreground',
        )}
      >
        {displayNode}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="absolute top-0 right-0 h-6 w-6 p-0 opacity-0 group-hover/value:opacity-100 transition-opacity z-10"
        onClick={handleCopy}
      >
        {copied ? (
          <Check className="h-3 w-3 text-emerald-500" />
        ) : (
          <Copy className="h-3 w-3" />
        )}
      </Button>
    </div>
  );
}

function SnapshotDiff({
  before,
  after,
}: {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}) {
  const allKeys = useMemo(() => {
    const keys = new Set<string>();
    if (before) Object.keys(before).forEach((k) => keys.add(k));
    if (after) Object.keys(after).forEach((k) => keys.add(k));
    return Array.from(keys).sort();
  }, [before, after]);

  if (!before && !after) {
    return <p className="text-sm text-muted-foreground italic">No snapshot data available.</p>;
  }

  return (
    <div className="rounded-lg border overflow-hidden bg-card">
      <div className="grid grid-cols-3 bg-muted/50 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b">
        <span>Field</span>
        <span>Before</span>
        <span>After</span>
      </div>
      <div className="divide-y max-h-[400px] overflow-y-auto">
        {allKeys.map((key) => {
          const bVal = before?.[key];
          const aVal = after?.[key];
          const changed = JSON.stringify(bVal) !== JSON.stringify(aVal);
          return (
            <div
              key={key}
              className={cn(
                'grid grid-cols-3 px-3 py-3 gap-4 items-start',
                changed && 'bg-amber-50/30 dark:bg-amber-500/5',
              )}
            >
              <span className="text-[11px] font-semibold text-foreground break-all pt-0.5">
                {key}
              </span>
              <SnapshotValue value={bVal} type="before" changed={changed} />
              <SnapshotValue value={aVal} type="after" changed={changed} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────
function countChangedFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): number {
  if (!before && !after) return 0;
  const allKeys = new Set<string>();
  if (before) Object.keys(before).forEach((k) => allKeys.add(k));
  if (after) Object.keys(after).forEach((k) => allKeys.add(k));
  let count = 0;
  allKeys.forEach((key) => {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) count++;
  });
  return count;
}

function buildAuditColumns(onRowClick: (log: AuditLog) => void): ColumnDef<AuditLog>[] {
  return [
    {
      accessorKey: 'createdAt',
      header: 'Timestamp',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
          {format(new Date(row.original.createdAt), 'MMM dd, HH:mm:ss')}
        </span>
      ),
    },
    {
      accessorKey: 'actionType',
      header: 'Action',
      cell: ({ row }) => {
        const b = getActionBadge(row.original.actionType);
        return (
          <Badge variant="secondary" className={cn('shadow-none text-[11px] font-medium', b.className)}>
            {b.label}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'entityType',
      header: 'Entity',
      cell: ({ row }) => {
        const b = getEntityBadge(row.original.entityType);
        return (
          <Badge variant="outline" className={cn('shadow-none text-[11px] font-medium', b.className)}>
            {b.label}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'userRole',
      header: 'Role',
      cell: ({ row }) => (
        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize', getRoleBadge(row.original.userRole))}>
          {row.original.userRole.replace('_', ' ')}
        </span>
      ),
    },
    {
      accessorKey: 'userName',
      header: 'User',
      enableSorting: false,
      cell: ({ row }) => (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex flex-col min-w-[100px]">
                <span className="text-xs font-medium text-foreground truncate">
                  {row.original.userName || 'System'}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {row.original.userId.slice(0, 8)}…
                </span>
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              <div className="space-y-1">
                <p className="font-medium">{row.original.userName || 'System'}</p>
                <p className="font-mono text-xs text-muted-foreground">{row.original.userId}</p>
                <p className="text-[10px] text-muted-foreground">Click to copy User ID</p>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ),
    },
    {
      accessorKey: 'entityId',
      header: 'Entity ID',
      enableSorting: false,
      cell: ({ row }) => {
        const id = row.original.entityId;
        if (!id) return <span className="text-xs text-muted-foreground/50">—</span>;
        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  className="flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
                  onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(id); toast.success('Entity ID copied'); }}
                >
                  {id.slice(0, 8)}…
                  <Copy className="h-3 w-3 opacity-50" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="font-mono text-xs">{id}</p>
                <p className="text-[10px] text-muted-foreground">Click to copy</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
    },
    {
      accessorKey: 'ipAddress',
      header: 'IP Address',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.ipAddress || '—'}
        </span>
      ),
    },
    {
      id: 'changes',
      header: 'Changes',
      enableSorting: false,
      cell: ({ row }) => {
        const log = row.original;
        const hasSnapshot = log.beforeSnapshot || log.afterSnapshot;
        if (!hasSnapshot) return <span className="text-xs text-muted-foreground/50">—</span>;
        const n = countChangedFields(log.beforeSnapshot, log.afterSnapshot);
        return (
          <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
            <span className="font-medium">{n}</span> field{n !== 1 ? 's' : ''}
          </span>
        );
      },
    },
    {
      id: 'details',
      header: '',
      enableSorting: false,
      size: 40,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0"
          onClick={(e) => { e.stopPropagation(); onRowClick(row.original); }}
        >
          <Eye className="h-3.5 w-3.5" />
        </Button>
      ),
    },
  ];
}

// ─── Mobile Card ─────────────────────────────────────────
function MobileAuditCard({ log, onClick }: { log: AuditLog; onClick: () => void }) {
  const actionBadge = getActionBadge(log.actionType);
  const entityBadge = getEntityBadge(log.entityType);

  return (
    <div
      className="rounded-lg border p-4 space-y-3 hover:bg-muted/30 transition-colors cursor-pointer"
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className={cn('shadow-none text-[11px] font-medium', actionBadge.className)}>
            {actionBadge.label}
          </Badge>
          <Badge variant="outline" className={cn('shadow-none text-[11px] font-medium', entityBadge.className)}>
            {entityBadge.label}
          </Badge>
        </div>
        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize', getRoleBadge(log.userRole))}>
          {log.userRole.replace('_', ' ')}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <div>
          <span className="font-medium text-foreground">User: </span>
          <span className="truncate inline-block max-w-[100px] align-bottom">
            {log.userName || 'System'}
          </span>
        </div>
        <div>
          <span className="font-medium text-foreground">IP: </span>
          <span className="font-mono">{log.ipAddress || '—'}</span>
        </div>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="tabular-nums">{format(new Date(log.createdAt), 'MMM dd, HH:mm:ss')}</span>
        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs">
          <Eye className="mr-1 h-3 w-3" /> View
        </Button>
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────
export function AuditPage() {
  const [filters, setFilters] = useState<AuditFilters>({ page: 1, pageSize: 25 });
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const { data, isLoading } = useAuditLogs(filters);

  const updateFilters = (partial: Partial<AuditFilters>) => {
    setFilters((prev) => ({ ...prev, ...partial }));
  };

  const columns = useMemo(() => buildAuditColumns((log) => setSelectedLog(log)), []);

  const sortingState = useMemo(() => [{
    id: filters.sortBy || 'createdAt',
    desc: (filters.sortOrder || 'DESC') === 'DESC',
  }], [filters.sortBy, filters.sortOrder]);

  const logs = data?.data || [];

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (!selectedLog || !logs.length) return;
    const currentIndex = logs.findIndex((l) => l.id === selectedLog.id);
    if (direction === 'prev' && currentIndex > 0) setSelectedLog(logs[currentIndex - 1]);
    else if (direction === 'next' && currentIndex < logs.length - 1) setSelectedLog(logs[currentIndex + 1]);
  };

  const currentIndex = logs.findIndex((l) => l.id === selectedLog?.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < logs.length - 1;

  return (
    <PageContainer
      title="Audit Logs"
      description="Review, filter, and inspect activity history across the platform."
    >
      <div className="space-y-4">
        <StatsCards onFilter={updateFilters} />
        <AuditFiltersBar filters={filters} onChange={updateFilters} />

        {/* Desktop */}
        <Card className="border-border/50 overflow-hidden hidden md:block">
          <DataTable
            columns={columns}
            data={logs}
            isLoading={isLoading}
            onRowClick={setSelectedLog}
            manualPagination
            manualSorting
            sorting={sortingState}
            onSortingChange={(s) => {
              if (s.length > 0) {
                updateFilters({ sortBy: s[0].id, sortOrder: s[0].desc ? 'DESC' : 'ASC', page: 1 });
              }
            }}
            currentPage={data?.pagination.page ?? 1}
            totalPages={data?.pagination.totalPages ?? 1}
            totalCount={data?.pagination.total ?? 0}
            pageSize={filters.pageSize}
            onPageChange={(p) => updateFilters({ page: p })}
            onPageSizeChange={(s) => updateFilters({ pageSize: s, page: 1 })}
          />
        </Card>

        {/* Mobile cards */}
        <div className="md:hidden space-y-3">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !logs.length ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Shield className="h-10 w-10 mb-2 opacity-30" />
              <p className="text-sm">No audit logs found</p>
            </div>
          ) : (
            logs.map((log) => (
              <MobileAuditCard key={log.id} log={log} onClick={() => setSelectedLog(log)} />
            ))
          )}
        </div>

        <AuditDetailDrawer
          log={selectedLog}
          onClose={() => setSelectedLog(null)}
          onNavigate={handleNavigate}
          hasPrev={hasPrev}
          hasNext={hasNext}
          getActionBadge={getActionBadge}
          getEntityBadge={getEntityBadge}
          getRoleBadge={getRoleBadge}
          SnapshotDiff={SnapshotDiff}
        />
      </div>
    </PageContainer>
  );
}
