import { WidgetShell } from '@/components/ui/widget-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import {
  CheckCircle,
  XCircle,
  Zap,
  Download,
  RotateCcw,
  Plus,
  Activity,
  Settings,
  UserPlus,
  FileText,
} from 'lucide-react';
import type { ActivityItem } from '@/types/dashboard.types';

const actionIcons: Record<string, typeof CheckCircle> = {
  generate: Zap,
  approve: CheckCircle,
  reject: XCircle,
  export: Download,
  regenerate: RotateCcw,
  login: Activity,
  config_change: Settings,
  user_create: UserPlus,
  user_update: UserPlus,
  edit: FileText,
  parse: FileText,
  generated: Zap,
  approved: CheckCircle,
  rejected: XCircle,
  exported: Download,
  regenerated: RotateCcw,
  created: Plus,
};

const actionColors: Record<string, string> = {
  generate: 'text-blue-500 bg-blue-500/10',
  approve: 'text-emerald-500 bg-emerald-500/10',
  reject: 'text-red-500 bg-red-500/10',
  export: 'text-purple-500 bg-purple-500/10',
  regenerate: 'text-amber-500 bg-amber-500/10',
  login: 'text-sky-500 bg-sky-500/10',
  config_change: 'text-orange-500 bg-orange-500/10',
  user_create: 'text-teal-500 bg-teal-500/10',
  user_update: 'text-teal-500 bg-teal-500/10',
  edit: 'text-indigo-500 bg-indigo-500/10',
  parse: 'text-cyan-500 bg-cyan-500/10',
  generated: 'text-blue-500 bg-blue-500/10',
  approved: 'text-emerald-500 bg-emerald-500/10',
  rejected: 'text-red-500 bg-red-500/10',
  exported: 'text-purple-500 bg-purple-500/10',
  regenerated: 'text-amber-500 bg-amber-500/10',
  created: 'text-sky-500 bg-sky-500/10',
};

const actionLabels: Record<string, string> = {
  generate: 'generated test cases',
  approve: 'approved',
  reject: 'rejected',
  export: 'exported',
  regenerate: 'regenerated',
  login: 'logged in',
  config_change: 'updated config',
  user_create: 'created user',
  user_update: 'updated user',
  edit: 'edited',
  parse: 'parsed ticket',
};

const entityTypeLabels: Record<string, string> = {
  test_case: 'Test Case',
  test_step: 'Test Step',
  jira_ticket: 'Jira Ticket',
  user: 'User',
  settings: 'Settings',
  export: 'Export',
  generation_job: 'Generation Job',
};

function getEntityLink(entityType?: string): string | null {
  if (!entityType) return null;
  const linkMap: Record<string, string> = {
    test_case: '/test-cases',
    jira_ticket: '/jira-tickets',
    generation_job: '/generation-queue',
    export: '/exports',
    user: '/admin/users',
  };
  return linkMap[entityType] || null;
}

interface ActivityFeedProps {
  activities: ActivityItem[];
  isLoading?: boolean;
  isError?: boolean;
}

export function ActivityFeed({ activities, isLoading, isError }: ActivityFeedProps) {
  return (
    <WidgetShell
      title="Recent Activity"
      icon={<Activity className="h-4 w-4" />}
      isLoading={isLoading}
      isError={isError}
      errorMessage="Failed to load activity"
      action={
        <Link to="/audit" className="text-xs text-primary hover:underline">
          View All →
        </Link>
      }
    >
      {activities.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-8 w-8" />}
          title="No activity yet"
          description="Actions like generating, approving, and exporting will appear here."
        />
      ) : (
        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
          {activities.map((item) => {
            const Icon = actionIcons[item.action] || Zap;
            const colorClass = actionColors[item.action] || 'text-muted-foreground bg-muted';
            const label = actionLabels[item.action] || item.action;
            return (
              <div key={item.id} className="flex items-start gap-2.5">
                <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${colorClass}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs leading-relaxed">
                    <span className="text-muted-foreground">{label}</span>
                    {item.entityType && (() => {
                      const readableType = entityTypeLabels[item.entityType] || item.entityType.replace(/_/g, ' ');
                      const link = getEntityLink(item.entityType);
                      return link ? (
                        <Link to={link} className="font-medium ml-1 text-primary hover:underline">{readableType}</Link>
                      ) : (
                        <span className="font-medium ml-1">{readableType}</span>
                      );
                    })()}
                    {item.target && (
                      <span className="font-medium ml-1 truncate">{item.target}</span>
                    )}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </WidgetShell>
  );
}
