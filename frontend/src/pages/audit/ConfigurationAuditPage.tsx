import { Settings2, Activity, Link2, ShieldAlert } from 'lucide-react';
import { format } from 'date-fns';
import { CategoryAuditPage } from './shared/CategoryAuditPage';
import type { CategoryPageConfig } from './shared/CategoryAuditPage';

const todayStr = format(new Date(), 'yyyy-MM-dd');

const config: CategoryPageConfig = {
  entityType: 'configuration',
  title: 'Configuration Audit',
  description: 'Monitor all system changes to settings, Jira projects and their members.',
  pageIcon: Settings2,
  statCards: [
    {
      label: 'Total Config Events',
      icon: ShieldAlert,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-500/10',
      valueKey: 'totalLogs',
      filterOnClick: { page: 1 },
    },
    {
      label: "Today's Changes",
      icon: Activity,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/10',
      valueKey: 'todayActivity',
      filterOnClick: { startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Config Changes Today',
      icon: Link2,
      color: 'text-lime-600 dark:text-lime-400',
      bg: 'bg-lime-500/10',
      valueKey: 'configChangesToday',
      filterOnClick: { actionType: 'config_change', startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Unique Admins',
      icon: Settings2,
      color: 'text-violet-600 dark:text-violet-400',
      bg: 'bg-violet-500/10',
      valueKey: 'uniqueUsers',
      filterOnClick: { startDate: todayStr, endDate: todayStr, page: 1 },
    },
  ],
  allowedActionTypes: [{ value: 'config_change', label: 'Config Change' }],
  emptyStateMessage: 'No configuration events found',
};

export function ConfigurationAuditPage() {
  return <CategoryAuditPage config={config} />;
}
