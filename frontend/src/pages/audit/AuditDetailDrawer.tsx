import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { format } from 'date-fns';
import {
  Shield,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/utils/cn';
import type { AuditLog } from '@/types/audit.types';
import { ROLE_LABELS } from '@/config/constants';
import type { UserRole } from '@/types/user.types';

interface AuditDetailDrawerProps {
  log: AuditLog | null;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  /** Where the open item stands in the list, counted from 1 */
  position?: number;
  total?: number;
  getActionBadge: (action: any) => { label: string; className: string };
  getEntityBadge: (entity: any) => { label: string; className: string };
  getRoleBadge: (role: string) => string;
  SnapshotDiff: React.ComponentType<{ before: any; after: any }>;
}

export function AuditDetailDrawer({
  log,
  onClose,
  onNavigate,
  position = 0,
  total = 0,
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
        <DrawerHeader
          title="Audit Log Detail"
          description="View detailed information for this audit event."
          hideDescription
          steps={
          onNavigate && {
            noun: 'record',
            position,
            total,
            onStep: (direction) => onNavigate(direction === 1 ? 'next' : 'prev'),
          }
        }
        >
          {log && (
            <>
              <div className="flex items-center justify-between px-4 pb-3 sm:px-6">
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
            </>
          )}
        </DrawerHeader>

        {log ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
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
