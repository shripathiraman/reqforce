import { Download, Activity, Users, FileDown } from 'lucide-react';
import { format } from 'date-fns';
import { CategoryAuditPage } from './shared/CategoryAuditPage';
import type { CategoryPageConfig } from './shared/CategoryAuditPage';

const todayStr = format(new Date(), 'yyyy-MM-dd');

const config: CategoryPageConfig = {
  entityType: 'export',
  title: 'Exports Audit',
  description: 'Review all data export events and track who exported what and when.',
  pageIcon: Download,
  statCards: [
    {
      label: 'Total Exports',
      icon: FileDown,
      color: 'text-cyan-600 dark:text-cyan-400',
      bg: 'bg-cyan-500/10',
      valueKey: 'totalLogs',
      filterOnClick: { page: 1 },
    },
    {
      label: "Today's Exports",
      icon: Activity,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/10',
      valueKey: 'todayActivity',
      filterOnClick: { startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Export Actions Today',
      icon: Download,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-500/10',
      valueKey: 'configChangesToday',
      filterOnClick: { actionType: 'export', startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Unique Exporters',
      icon: Users,
      color: 'text-violet-600 dark:text-violet-400',
      bg: 'bg-violet-500/10',
      valueKey: 'uniqueUsers',
      filterOnClick: { page: 1 },
    },
  ],
  allowedActionTypes: [
    { value: 'export', label: 'Export' },
  ],
  emptyStateMessage: 'No export events found',
};

export function ExportsAuditPage() {
  return <CategoryAuditPage config={config} />;
}
