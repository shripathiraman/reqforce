import { useState, useMemo } from 'react';
import { format } from 'date-fns';
import {
  Shield,
  Activity,
  Users,
  Settings2,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
  Eye,
  Loader2,
  ArrowUpDown,
  FileText,
  Copy,
} from 'lucide-react';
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
function StatsCards() {
  const { data: stats, isLoading } = useAuditStats();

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

  return (
    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <Card key={c.label} className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', c.bg)}>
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
    <div className="rounded-lg border overflow-hidden">
      <div className="grid grid-cols-3 bg-muted/50 px-3 py-2 text-xs font-semibold text-muted-foreground border-b">
        <span>Field</span>
        <span>Before</span>
        <span>After</span>
      </div>
      <div className="divide-y max-h-80 overflow-y-auto">
        {allKeys.map((key) => {
          const bVal = before?.[key];
          const aVal = after?.[key];
          const changed = JSON.stringify(bVal) !== JSON.stringify(aVal);
          return (
            <div
              key={key}
              className={cn(
                'grid grid-cols-3 px-3 py-2 text-xs',
                changed && 'bg-amber-50/50 dark:bg-amber-500/5',
              )}
            >
              <span className="font-medium text-foreground break-all">{key}</span>
              <span className={cn('font-mono break-all', changed ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
                {bVal !== undefined ? JSON.stringify(bVal) : <span className="italic text-muted-foreground/50">—</span>}
              </span>
              <span className={cn('font-mono break-all', changed ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}>
                {aVal !== undefined ? JSON.stringify(aVal) : <span className="italic text-muted-foreground/50">—</span>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Detail Drawer ───────────────────────────────────────
function AuditDetailDrawer({
  log,
  onClose,
}: {
  log: AuditLog;
  onClose: () => void;
}) {
  const actionBadge = getActionBadge(log.actionType);
  const entityBadge = getEntityBadge(log.entityType);

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 z-40 bg-black/30" onClick={onClose} />
      {/* Drawer */}
      <div className="fixed right-0 top-0 z-50 h-full w-full max-w-xl border-l bg-background shadow-xl animate-in slide-in-from-right overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-6 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">Audit Log Detail</h2>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-6 p-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Action</p>
              <Badge variant="secondary" className={cn('shadow-none font-medium', actionBadge.className)}>
                {actionBadge.label}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Entity</p>
              <Badge variant="outline" className={cn('shadow-none font-medium', entityBadge.className)}>
                {entityBadge.label}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">User Role</p>
              <Badge variant="secondary" className={cn('shadow-none font-medium capitalize', getRoleBadge(log.userRole))}>
                {log.userRole.replace('_', ' ')}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Timestamp</p>
              <p className="text-sm font-medium">{format(new Date(log.createdAt), 'MMM dd, yyyy HH:mm:ss')}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">User ID</p>
              <p className="text-xs font-mono text-foreground break-all">{log.userId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Entity ID</p>
              <p className="text-xs font-mono text-foreground break-all">{log.entityId || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">IP Address</p>
              <p className="text-xs font-mono text-foreground">{log.ipAddress || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Log ID</p>
              <p className="text-xs font-mono text-muted-foreground break-all">{log.id}</p>
            </div>
          </div>

          {/* User Agent */}
          {log.userAgent && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">User Agent</p>
              <p className="text-xs font-mono text-muted-foreground bg-muted/50 rounded-md px-3 py-2 break-all">
                {log.userAgent}
              </p>
            </div>
          )}

          {/* Snapshot Diff */}
          <div>
            <h3 className="text-sm font-semibold mb-3">Change Comparison</h3>
            <SnapshotDiff before={log.beforeSnapshot} after={log.afterSnapshot} />
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Table ───────────────────────────────────────────────
function AuditTable({
  data,
  isLoading,
  sortBy,
  sortOrder,
  onSort,
  onRowClick,
}: {
  data: AuditLog[];
  isLoading: boolean;
  sortBy: string;
  sortOrder: string;
  onSort: (field: string) => void;
  onRowClick: (log: AuditLog) => void;
}) {
  function SortHeader({ field, children }: { field: string; children: React.ReactNode }) {
    const active = sortBy === field;
    return (
      <button
        className="flex items-center gap-1 hover:text-foreground transition-colors"
        onClick={() => onSort(field)}
      >
        {children}
        {active ? (
          sortOrder === 'ASC' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <Shield className="h-12 w-12 mb-3 opacity-30" />
        <p className="text-sm font-medium">No audit logs found</p>
        <p className="text-xs mt-1">Try adjusting your filters</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">
              <SortHeader field="createdAt">Timestamp</SortHeader>
            </th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">
              <SortHeader field="actionType">Action</SortHeader>
            </th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">
              <SortHeader field="entityType">Entity</SortHeader>
            </th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">
              <SortHeader field="userRole">Role</SortHeader>
            </th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">User ID</th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Entity ID</th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">IP Address</th>
            <th className="whitespace-nowrap px-4 py-3 text-left font-medium">Changes</th>
            <th className="whitespace-nowrap px-4 py-3 text-right font-medium sr-only">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {data.map((log) => {
            const actionBadge = getActionBadge(log.actionType);
            const entityBadge = getEntityBadge(log.entityType);
            const hasSnapshot = log.beforeSnapshot || log.afterSnapshot;
            const changedFields = countChangedFields(log.beforeSnapshot, log.afterSnapshot);
            return (
              <tr
                key={log.id}
                className="hover:bg-muted/30 transition-colors cursor-pointer group"
                onClick={() => onRowClick(log)}
              >
                <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                  {format(new Date(log.createdAt), 'MMM dd, HH:mm:ss')}
                </td>
                <td className="px-4 py-3">
                  <Badge variant="secondary" className={cn('shadow-none text-[11px] font-medium', actionBadge.className)}>
                    {actionBadge.label}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="outline" className={cn('shadow-none text-[11px] font-medium', entityBadge.className)}>
                    {entityBadge.label}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize', getRoleBadge(log.userRole))}>
                    {log.userRole.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs font-mono text-muted-foreground max-w-[120px]">
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          className="flex items-center gap-1 hover:text-foreground transition-colors truncate"
                          onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(log.userId); toast.success('User ID copied'); }}
                        >
                          {log.userId.slice(0, 8)}…
                          <Copy className="h-3 w-3 opacity-0 group-hover:opacity-50" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top"><p className="font-mono text-xs">{log.userId}</p><p className="text-[10px] text-muted-foreground">Click to copy</p></TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </td>
                <td className="px-4 py-3 text-xs font-mono text-muted-foreground max-w-[120px]">
                  {log.entityId ? (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            className="flex items-center gap-1 hover:text-foreground transition-colors truncate"
                            onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(log.entityId!); toast.success('Entity ID copied'); }}
                          >
                            {log.entityId.slice(0, 8)}…
                            <Copy className="h-3 w-3 opacity-0 group-hover:opacity-50" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top"><p className="font-mono text-xs">{log.entityId}</p><p className="text-[10px] text-muted-foreground">Click to copy</p></TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ) : '—'}
                </td>
                <td className="px-4 py-3 text-xs font-mono text-muted-foreground">
                  {log.ipAddress || '—'}
                </td>
                <td className="px-4 py-3">
                  {hasSnapshot ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                      <span className="font-medium">{changedFields}</span> field{changedFields !== 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground/50">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRowClick(log);
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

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

// ─── Pagination ──────────────────────────────────────────
function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (s: number) => void;
}) {
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-sm">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span className="text-xs">
          Showing {start}–{end} of {total.toLocaleString()}
        </span>
        <span className="text-xs">|</span>
        <span className="text-xs">Rows per page:</span>
        <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(parseInt(v))}>
          <SelectTrigger className="h-7 w-[65px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZE_OPTIONS.map((s) => (
              <SelectItem key={s} value={String(s)}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          className="h-8 w-8 p-0"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="px-3 text-xs tabular-nums text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-8 w-8 p-0"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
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
          <span className="font-mono">{log.userId.slice(0, 8)}…</span>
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

  const handleSort = (field: string) => {
    setFilters((prev) => ({
      ...prev,
      sortBy: field,
      sortOrder: prev.sortBy === field && prev.sortOrder === 'DESC' ? 'ASC' : 'DESC',
    }));
  };

  return (
    <PageContainer
      title="Audit Logs"
      description="Review, filter, and inspect activity history across the platform."
    >
      <div className="space-y-4">
        {/* Stats */}
        <StatsCards />

        {/* Filters */}
        <AuditFiltersBar filters={filters} onChange={updateFilters} />

        {/* Table (desktop) + Cards (mobile) */}
        <Card className="border-border/50 overflow-hidden">
          {/* Desktop */}
          <div className="hidden md:block">
            <AuditTable
              data={data?.data || []}
              isLoading={isLoading}
              sortBy={filters.sortBy || 'createdAt'}
              sortOrder={filters.sortOrder || 'DESC'}
              onSort={handleSort}
              onRowClick={setSelectedLog}
            />
          </div>

          {/* Mobile */}
          <div className="md:hidden p-4 space-y-3">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : !data?.data.length ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Shield className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm">No audit logs found</p>
              </div>
            ) : (
              data.data.map((log) => (
                <MobileAuditCard key={log.id} log={log} onClick={() => setSelectedLog(log)} />
              ))
            )}
          </div>

          {/* Pagination */}
          {data?.pagination && (
            <Pagination
              page={data.pagination.page}
              pageSize={data.pagination.pageSize}
              total={data.pagination.total}
              totalPages={data.pagination.totalPages}
              onPageChange={(p) => updateFilters({ page: p })}
              onPageSizeChange={(s) => updateFilters({ pageSize: s, page: 1 })}
            />
          )}
        </Card>
      </div>

      {/* Detail Drawer */}
      {selectedLog && (
        <AuditDetailDrawer log={selectedLog} onClose={() => setSelectedLog(null)} />
      )}
    </PageContainer>
  );
}
