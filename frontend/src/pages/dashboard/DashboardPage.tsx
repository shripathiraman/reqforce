import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { StatsCards } from './StatsCards';
import { TokenUsageChart } from './TokenUsageChart';
import { ActivityFeed } from './ActivityFeed';
import { QueueHealthWidget } from './QueueHealthWidget';
import { RecentTestCasesWidget } from './RecentTestCasesWidget';
import { ExportStatusWidget } from './ExportStatusWidget';
import {
  useDashboardSummary,
  useDashboardTokenUsage,
  useDashboardActivity,
  useDashboardQueueHealth,
  useDashboardRecentTestCases,
  useDashboardExportStatus,
} from '@/hooks/useDashboard';

export function DashboardPage() {
  const { data: summary, isLoading: summaryLoading } = useDashboardSummary();
  const { data: tokenUsage, isLoading: tokenLoading, isError: tokenError } = useDashboardTokenUsage();
  const { data: activities, isLoading: actLoading, isError: actError } = useDashboardActivity();
  const { data: queueHealth, isLoading: queueLoading, isError: queueError } = useDashboardQueueHealth();
  const { data: recentTestCases, isLoading: tcLoading, isError: tcError } = useDashboardRecentTestCases();
  const { data: exportStatus, isLoading: exportLoading, isError: exportError } = useDashboardExportStatus();

  return (
    <PageContainer title="Dashboard" description="Pipeline health, activity, and operational overview.">
      <ErrorBoundary>
        <div className="space-y-4">
          {/* Row 1: KPI Cards */}
          <StatsCards summary={summary} isLoading={summaryLoading} />

          {/* Row 2: Token Usage (3/5) + Queue Health (2/5) */}
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <TokenUsageChart 
                data={tokenUsage ?? []} 
                isLoading={tokenLoading} 
                isError={tokenError} 
                className="h-full"
              />
            </div>
            <div className="lg:col-span-2">
              <QueueHealthWidget 
                data={queueHealth} 
                isLoading={queueLoading} 
                isError={queueError} 
                className="h-full"
              />
            </div>
          </div>

          {/* Row 3: Recent Activity (1/3) + Recent Test Cases (1/3) + Export Status (1/3) */}
          <div className="grid gap-4 lg:grid-cols-3">
            <ActivityFeed activities={activities ?? []} isLoading={actLoading} isError={actError} />
            <RecentTestCasesWidget data={recentTestCases} isLoading={tcLoading} isError={tcError} />
            <ExportStatusWidget data={exportStatus} isLoading={exportLoading} isError={exportError} />
          </div>
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
