import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover';
import { useUnreadCount, useNotificationList, useMarkAllAsRead } from '@/hooks/useNotificationQueries';
import { cn } from '@/utils/cn';

export function NotificationsPopover() {
  const navigate = useNavigate();
  const { data: unreadCount } = useUnreadCount();
  const { data: notifications } = useNotificationList({ limit: 5 });
  const markAllAsRead = useMarkAllAsRead();

  const items = Array.isArray(notifications) ? notifications : notifications?.data ?? [];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" strokeWidth={1.75} />
          {(unreadCount ?? 0) > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
              {(unreadCount ?? 0) > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0" sideOffset={8}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Notifications
          </h3>
          {(unreadCount ?? 0) > 0 && (
            <button
              onClick={() => markAllAsRead.mutate()}
              className="flex items-center gap-1 text-xs text-slate-500 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              <CheckCheck className="h-3 w-3" />
              Mark all read
            </button>
          )}
        </div>

        {/* List */}
        <div className="max-h-[320px] overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">
              No notifications yet
            </p>
          ) : (
            items.slice(0, 5).map((n: { id: string; title: string; message: string; isRead: boolean; createdAt: string }) => (
              <div
                key={n.id}
                className={cn(
                  'border-b border-slate-100 px-4 py-3 last:border-0 dark:border-slate-800/50',
                  !n.isRead && 'bg-slate-50 dark:bg-slate-900/50'
                )}
              >
                <div className="flex items-start gap-2">
                  {!n.isRead && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
                  )}
                  <div className="flex-1 overflow-hidden">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {n.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {n.message}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {new Date(n.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => navigate('/notifications')}
            className="flex w-full items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            View all notifications
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
