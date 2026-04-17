import { WidgetShell } from '@/components/ui/widget-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/utils/cn';
import { FlaskConical } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import type { RecentTestCase } from '@/types/dashboard.types';

const statusColors: Record<string, string> = {
  pending_review: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  archived: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400',
};

const priorityColors: Record<string, string> = {
  high: 'text-red-600 dark:text-red-400',
  medium: 'text-amber-600 dark:text-amber-400',
  low: 'text-emerald-600 dark:text-emerald-400',
};

interface RecentTestCasesWidgetProps {
  data: RecentTestCase[] | null | undefined;
  isLoading?: boolean;
  isError?: boolean;
}

export function RecentTestCasesWidget({ data, isLoading, isError }: RecentTestCasesWidgetProps) {
  return (
    <WidgetShell
      title="Recent Test Cases"
      icon={<FlaskConical className="h-4 w-4" />}
      isLoading={isLoading}
      isError={isError}
      errorMessage="Failed to load test cases"
      action={
        <Link to="/test-cases" className="text-xs text-primary hover:underline">
          View All →
        </Link>
      }
    >
      {!data || data.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-8 w-8" />}
          title="No test cases yet"
          description="Generated test cases will appear here. Start by syncing Jira tickets."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left">
                <th className="pb-2 pr-3 font-medium text-muted-foreground">TC ID</th>
                <th className="pb-2 pr-3 font-medium text-muted-foreground">Title</th>
                <th className="pb-2 pr-3 font-medium text-muted-foreground">Priority</th>
                <th className="pb-2 pr-3 font-medium text-muted-foreground">Status</th>
                <th className="pb-2 font-medium text-muted-foreground">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.slice(0, 8).map((tc) => (
                <tr key={tc.id} className="hover:bg-muted/50">
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <span className="font-mono text-[11px] font-medium text-primary">
                      {tc.testCaseId || tc.id.slice(0, 8)}
                    </span>
                  </td>
                  <td className="py-2 pr-3 max-w-[180px]">
                    <p className="font-medium truncate" title={tc.title}>{tc.title}</p>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <span className={cn('font-medium capitalize', priorityColors[tc.priority] || '')}>
                      {tc.priority}
                    </span>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <span className={cn(
                      'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium',
                      statusColors[tc.status] || 'bg-muted text-muted-foreground'
                    )}>
                      {tc.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-2 whitespace-nowrap text-muted-foreground">
                    {formatDistanceToNow(new Date(tc.createdAt), { addSuffix: true })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetShell>
  );
}
