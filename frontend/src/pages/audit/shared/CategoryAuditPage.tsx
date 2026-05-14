import React, { useState, useMemo } from 'react';
import { format } from 'date-fns';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import {
  Search,
  X,
  Eye,
  Loader2,
  Copy,
  Shield,
  RefreshCcw,
  type LucideIcon,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { toast } from 'sonner';
import { formatActionType } from '@/utils/action-type';
import { DataTable } from '@/components/shared/DataTable';
import { AuditDetailDrawer } from '@/pages/audit/AuditDetailDrawer';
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
import { cn } from '@/utils/cn';
import { useAuditLogs, useAuditStats } from '@/hooks/useAudit';
import {
  getActionBadge,
  getEntityBadge,
  getRoleBadge,
  SnapshotDiff,
  countChangedFields,
} from './audit-badge-helpers';
import type { AuditLog, AuditFilters, AuditActionType, AuditEntityType } from '@/types/audit.types';

// ─── Types ────────────────────────────────────────────────

export interface StatCardConfig {
  label: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  /** Which stats field to display */
  valueKey: 'totalLogs' | 'todayActivity' | 'configChangesToday' | 'uniqueUsers';
  /** Filters to apply when the card is clicked */
  filterOnClick?: Partial<AuditFilters>;
}

export interface CategoryPageConfig {
  entityType: AuditEntityType;
  title: string;
  description: string;
  pageIcon: LucideIcon;
  /** Ordered list of 4 stat cards */
  statCards: [StatCardConfig, StatCardConfig, StatCardConfig, StatCardConfig];
  /** Subset of action types to show in the filter dropdown */
  allowedActionTypes: { value: AuditActionType; label: string }[];
  /** Shown when the table is empty */
  emptyStateMessage?: string;
  /** When true, shows a "Coming Soon" overlay instead of the table */
  comingSoon?: boolean;
}

// ─── Stats Cards ─────────────────────────────────────────

function CategoryStatsCards({
  cards,
  entityType,
  onFilter,
}: {
  cards: [StatCardConfig, StatCardConfig, StatCardConfig, StatCardConfig];
  entityType: AuditEntityType;
  onFilter: (f: Partial<AuditFilters>) => void;
}) {
  const { data: stats, isLoading } = useAuditStats(entityType);

  return (
    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const value = stats ? stats[card.valueKey] : undefined;
        return (
          <Card
            key={card.label}
            className="border-border/50 hover:border-primary/30 transition-all cursor-pointer group"
            onClick={() => card.filterOnClick && onFilter(card.filterOnClick)}
          >
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg transition-transform group-hover:scale-110', card.bg)}>
                  <card.icon className={cn('h-5 w-5', card.color)} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground truncate">{card.label}</p>
                  <p className="text-xl font-bold tabular-nums">
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : value !== undefined ? (
                      (value as number).toLocaleString()
                    ) : (
                      '—'
                    )}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ─── Filters Bar ─────────────────────────────────────────

function CategoryFiltersBar({
  filters,
  actionTypes,
  roles,
  onChange,
}: {
  filters: AuditFilters;
  actionTypes: { value: string; label: string }[];
  roles: { value: string; label: string }[];
  onChange: (f: Partial<AuditFilters>) => void;
}) {
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const hasActiveFilters =
    filters.actionType || filters.userRole || filters.search || filters.startDate || filters.endDate;

  return (
    <Card className="border-border/50">
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by user, entity ID, IP…"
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
            <SelectTrigger className="w-[165px] h-9">
              <SelectValue placeholder="Action Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">All Actions</SelectItem>
              {actionTypes.map((a) => (
                <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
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
              {roles.map((r) => (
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

// ─── Table Columns ────────────────────────────────────────

function buildCategoryColumns(onRowClick: (log: AuditLog) => void): ColumnDef<AuditLog>[] {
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
                  onClick={(e) => {
                    e.stopPropagation();
                    navigator.clipboard.writeText(id);
                    toast.success('Entity ID copied');
                  }}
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

function MobileCategoryCard({ log, onClick }: { log: AuditLog; onClick: () => void }) {
  const actionBadge = getActionBadge(log.actionType);

  return (
    <div
      className="rounded-lg border p-4 space-y-3 hover:bg-muted/30 transition-colors cursor-pointer"
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <Badge variant="secondary" className={cn('shadow-none text-[11px] font-medium', actionBadge.className)}>
          {actionBadge.label}
        </Badge>
        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize', getRoleBadge(log.userRole))}>
          {log.userRole.replace('_', ' ')}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <div>
          <span className="font-medium text-foreground">User: </span>
          <span className="truncate inline-block max-w-[100px] align-bottom">{log.userName || 'System'}</span>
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

// ─── Coming Soon Overlay ──────────────────────────────────

function ComingSoonOverlay({ entityType }: { entityType: AuditEntityType }) {
  const eb = getEntityBadge(entityType);
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center space-y-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
        <Shield className="h-8 w-8 text-muted-foreground/40" />
      </div>
      <div>
        <Badge variant="outline" className={cn('shadow-none text-[11px] font-medium mb-3', eb.className)}>
          {eb.label}
        </Badge>
        <p className="text-lg font-semibold text-foreground">Audit logging coming soon</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">
          Audit tracking for {eb.label.toLowerCase()} events is not yet wired up. Once enabled, all activity will appear here automatically.
        </p>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────

export function CategoryAuditPage({ config }: { config: CategoryPageConfig }) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AuditFilters>({
    page: 1,
    pageSize: 25,
    entityType: config.entityType,
  });
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const { data, isLoading, isFetching } = useAuditLogs(filters);
  const { data: stats } = useAuditStats(config.entityType);

  const actionTypes = useMemo(() => {
    if (stats?.availableActions?.length) {
      return stats.availableActions.map((type) => ({
        value: type,
        label: formatActionType(type),
      }));
    }
    return config.allowedActionTypes || [];
  }, [stats?.availableActions, config.allowedActionTypes]);

  const roles = useMemo(() => {
    if (stats?.availableRoles?.length) {
      return stats.availableRoles.map((role) => ({
        value: role,
        label: role.charAt(0).toUpperCase() + role.slice(1),
      }));
    }
    return [];
  }, [stats?.availableRoles]);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.audit.all });
    toast.success(`${config.title} refreshed`);
  };

  const updateFilters = (partial: Partial<AuditFilters>) => {
    setFilters((prev) => ({ ...prev, ...partial, entityType: config.entityType }));
  };

  const columns = useMemo(() => buildCategoryColumns((log) => setSelectedLog(log)), []);

  const sortingState = useMemo<SortingState>(() => [{
    id: filters.sortBy || 'createdAt',
    desc: (filters.sortOrder || 'DESC') === 'DESC',
  }], [filters.sortBy, filters.sortOrder]);

  const logs = data?.data || [];

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (!selectedLog || !logs.length) return;
    const idx = logs.findIndex((l) => l.id === selectedLog.id);
    if (direction === 'prev' && idx > 0) setSelectedLog(logs[idx - 1]);
    else if (direction === 'next' && idx < logs.length - 1) setSelectedLog(logs[idx + 1]);
  };

  const currentIndex = logs.findIndex((l) => l.id === selectedLog?.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < logs.length - 1;

  return (
    <PageContainer
      title={config.title}
      description={config.description}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isFetching}
          className="bg-white dark:bg-slate-900 shadow-sm border-slate-200 dark:border-slate-800"
        >
          <RefreshCcw className={cn("mr-2 h-4 w-4", isFetching && "animate-spin")} />
          Refresh
        </Button>
      }
    >
      <div className="space-y-4">
        <CategoryStatsCards
          cards={config.statCards}
          entityType={config.entityType}
          onFilter={updateFilters}
        />

        {config.comingSoon ? (
          <Card className="border-border/50">
            <ComingSoonOverlay entityType={config.entityType} />
          </Card>
        ) : (
          <>
            <CategoryFiltersBar
              filters={filters}
              actionTypes={actionTypes}
              roles={roles}
              onChange={updateFilters}
            />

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

            {/* Mobile */}
            <div className="md:hidden space-y-3">
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : !logs.length ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Shield className="h-10 w-10 mb-2 opacity-30" />
                  <p className="text-sm">{config.emptyStateMessage ?? 'No audit logs found'}</p>
                </div>
              ) : (
                logs.map((log) => (
                  <MobileCategoryCard key={log.id} log={log} onClick={() => setSelectedLog(log)} />
                ))
              )}
            </div>
          </>
        )}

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
