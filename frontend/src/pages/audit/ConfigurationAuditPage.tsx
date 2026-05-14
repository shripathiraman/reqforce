import { Settings2, Activity, Link2, ShieldAlert } from 'lucide-react';
import { format } from 'date-fns';
import { CategoryAuditPage } from './shared/CategoryAuditPage';
import type { CategoryPageConfig } from './shared/CategoryAuditPage';

const todayStr = format(new Date(), 'yyyy-MM-dd');

const config: CategoryPageConfig = {
  entityType: 'configuration',
  title: 'Configuration Audit',
  description: 'Monitor all system configuration changes, setting updates, and integration events.',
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
      label: 'Integration Events Today',
      icon: Link2,
      color: 'text-lime-600 dark:text-lime-400',
      bg: 'bg-lime-500/10',
      valueKey: 'configChangesToday',
      filterOnClick: { actionType: 'integration_connected', startDate: todayStr, endDate: todayStr, page: 1 },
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
  allowedActionTypes: [
    { value: 'new', label: 'New' },
    { value: 'edit', label: 'Edit' },
    { value: 'delete', label: 'Delete' },
    { value: 'config_change', label: 'Config Change' },
    { value: 'integration_connected', label: 'Integration' },
  ],
  emptyStateMessage: 'No configuration events found',
};

export function ConfigurationAuditPage() {
  return <CategoryAuditPage config={config} />;
}
