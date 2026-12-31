import { format } from 'date-fns';
import {
  Shield,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import type { AuditLog } from '@/types/audit.types';
import { ROLE_LABELS } from '@/config/constants';
import type { UserRole } from '@/types/user.types';

interface AuditDetailDrawerProps {
  log: AuditLog | null;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  getActionBadge: (action: any) => { label: string; className: string };
  getEntityBadge: (entity: any) => { label: string; className: string };
  getRoleBadge: (role: string) => string;
  SnapshotDiff: React.ComponentType<{ before: any; after: any }>;
}

export function AuditDetailDrawer({
  log,
  onClose,
  onNavigate,
  hasPrev = false,
  hasNext = false,
  getActionBadge,
  getEntityBadge,
  getRoleBadge,
  SnapshotDiff,
}: AuditDetailDrawerProps) {
  const actionBadge = log ? getActionBadge(log.actionType) : null;
  const entityBadge = log ? getEntityBadge(log.entityType) : null;

  return (
    <Sheet open={!!log} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl flex flex-col p-0 gap-0 overflow-hidden"
        hideCloseButton
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Audit Log Detail</SheetTitle>
          <SheetDescription>View detailed information for this audit event.</SheetDescription>
        </SheetHeader>

        {log ? (
          <div className="flex flex-col h-full overflow-hidden">
            {/* Standard Header Row 1 */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasPrev || !onNavigate}
                    onClick={() => hasPrev && onNavigate && onNavigate('prev')}
                    title="Previous record"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasNext || !onNavigate}
                    onClick={() => hasNext && onNavigate && onNavigate('next')}
                    title="Next record"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mx-auto text-sm font-bold text-foreground">
                  Audit Log Detail
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={onClose}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Standard Header Row 2 */}
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="flex items-center gap-3 overflow-hidden">
                  {actionBadge && (
                    <Badge variant="secondary" className={cn('shadow-none text-[11px] font-medium shrink-0', actionBadge.className)}>
                      {actionBadge.label}
                    </Badge>
                  )}
                  {entityBadge && (
                    <Badge variant="outline" className={cn('shadow-none text-[11px] font-medium shrink-0', entityBadge.className)}>
                      {entityBadge.label}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium', getRoleBadge(log.userRole))}>
                    {ROLE_LABELS[log.userRole as UserRole] ?? log.userRole}
                  </span>
                </div>
              </div>

              {/* Title display */}
              <div className="px-6 pb-4">
                <p className="text-xs font-mono text-muted-foreground text-center truncate">
                  ID: {log.id}
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Timestamp</p>
                  <p className="text-sm font-medium">{format(new Date(log.createdAt), 'MMM dd, yyyy HH:mm:ss')}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">IP Address</p>
                  <p className="text-sm font-mono">{log.ipAddress || '—'}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-1">User ID</p>
                  <p className="text-xs font-mono text-foreground break-all bg-muted/30 p-2 rounded">{log.userId}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-1">Entity ID</p>
                  <p className="text-xs font-mono text-foreground break-all bg-muted/30 p-2 rounded">{log.entityId || '—'}</p>
                </div>
              </div>

              {/* User Agent */}
              {log.userAgent && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">User Agent</p>
                  <p className="text-xs font-mono text-muted-foreground bg-muted/30 rounded-md px-3 py-2 break-all">
                    {log.userAgent}
                  </p>
                </div>
              )}

              {/* Snapshot Diff */}
              <div className="pt-2">
                <h3 className="text-sm font-semibold mb-3">Change Comparison</h3>
                <SnapshotDiff before={log.beforeSnapshot} after={log.afterSnapshot} />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            No log selected.
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
