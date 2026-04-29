import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  useNotificationList,
  useMarkAsRead,
  useMarkAllAsRead,
} from '@/hooks/useNotificationQueries';
import {
  Bell,
  BellOff,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Zap,
  Download,
  Ticket,
  CheckCheck,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type { NotificationType, Notification } from '@/types/notification.types';

const typeConfig: Record<NotificationType, { icon: typeof Bell; color: string; label: string }> = {
  ticket_detected: { icon: Ticket, color: 'text-blue-500', label: 'New Ticket' },
  generation_complete: { icon: CheckCircle, color: 'text-green-500', label: 'Generation Complete' },
  generation_failed: { icon: XCircle, color: 'text-red-500', label: 'Generation Failed' },
  approval_needed: { icon: Zap, color: 'text-blue-500', label: 'Approval Needed' },
  test_case_approved: { icon: CheckCircle, color: 'text-green-500', label: 'Test Case Approved' },
  test_case_rejected: { icon: XCircle, color: 'text-red-500', label: 'Test Case Rejected' },
  budget_alert: { icon: AlertTriangle, color: 'text-amber-500', label: 'Budget Alert' },
  export_ready: { icon: Download, color: 'text-sky-500', label: 'Export Ready' },
  parsing_failed: { icon: XCircle, color: 'text-red-500', label: 'Parsing Failed' },
  scoring_failed: { icon: XCircle, color: 'text-red-500', label: 'Scoring Failed' },
  review_required: { icon: AlertTriangle, color: 'text-amber-500', label: 'Review Required' },
  ticket_rejected: { icon: XCircle, color: 'text-red-500', label: 'Ticket Rejected' },
};

const getSeverity = (notification: Notification): 'info' | 'warning' | 'critical' => {
  if (notification.severity) {
    return notification.severity;
  }

  if (['generation_failed', 'parsing_failed', 'scoring_failed', 'ticket_rejected'].includes(notification.type)) {
    return 'critical';
  }

  if (['budget_alert', 'review_required', 'approval_needed'].includes(notification.type)) {
    return 'warning';
  }

  return 'info';
};

const severityBadge: Record<string, 'default' | 'secondary' | 'destructive'> = {
  info: 'secondary',
  warning: 'default',
  critical: 'destructive',
};

function NotificationItem({
  notification,
  onMarkRead,
}: {
  notification: Notification;
  onMarkRead: (id: string) => void;
}) {
  const config = typeConfig[notification.type];
  const Icon = config.icon;
  const severity = getSeverity(notification);

  return (
    <Card className={cn('transition-colors', !notification.isRead && 'border-primary/30 bg-primary/5')}>
      <CardContent className="flex items-start gap-4 py-4">
        <div className={cn('mt-0.5 shrink-0', config.color)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm">{notification.title}</span>
            <Badge variant={severityBadge[severity] ?? 'secondary'} className="text-xs">
              {severity}
            </Badge>
            {!notification.isRead && (
              <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">{notification.message}</p>
          <span className="text-xs text-muted-foreground mt-1 block">
            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
          </span>
        </div>
        <div className="flex gap-1 shrink-0">
          {!notification.isRead && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onMarkRead(notification.id)}>
              <CheckCircle className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function NotificationsPage() {
  const [tab, setTab] = useState<'all' | 'unread'>('all');

  const { data, isLoading } = useNotificationList();
  const markAsRead = useMarkAsRead();
  const markAllAsRead = useMarkAllAsRead();

  const allNotifications: Notification[] = data?.data ?? data?.items ?? [];
  const notifications = tab === 'unread'
    ? allNotifications.filter((notification) => !notification.isRead)
    : allNotifications;

  return (
    <PageContainer
      title="Notifications"
      description="View and manage your notifications."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => markAllAsRead.mutate()}
          disabled={markAllAsRead.isPending}
        >
          <CheckCheck className="mr-2 h-4 w-4" />
          Mark All Read
        </Button>
      }
    >
      <ErrorBoundary>
        <div className="space-y-4">
          {/* Tab toggle */}
          <div className="flex gap-1 rounded-lg border p-1 w-fit">
            {(['all', 'unread'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm capitalize transition-colors',
                  tab === t
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {isLoading ? (
            <LoadingSpinner />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={tab === 'unread' ? BellOff : Bell}
              title={tab === 'unread' ? 'All caught up!' : 'No notifications'}
              description={
                tab === 'unread'
                  ? 'You have no unread notifications.'
                  : 'Notifications will appear here as events occur.'
              }
            />
          ) : (
            <div className="space-y-2">
              {notifications.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                  onMarkRead={(id) => markAsRead.mutate(id)}
                />
              ))}
            </div>
          )}
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
