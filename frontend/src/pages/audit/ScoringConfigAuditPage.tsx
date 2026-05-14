import { Sliders, Activity, RotateCcw, Users } from 'lucide-react';
import { format } from 'date-fns';
import { CategoryAuditPage } from './shared/CategoryAuditPage';
import type { CategoryPageConfig } from './shared/CategoryAuditPage';

const todayStr = format(new Date(), 'yyyy-MM-dd');

const config: CategoryPageConfig = {
  entityType: 'scoring_config',
  title: 'Scoring Config Audit',
  description: 'Track all scoring rule configuration updates and rollbacks.',
  pageIcon: Sliders,
  statCards: [
    {
      label: 'Total Config Events',
      icon: Sliders,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-500/10',
      valueKey: 'totalLogs',
      filterOnClick: { page: 1 },
    },
    {
      label: "Today's Activity",
      icon: Activity,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/10',
      valueKey: 'todayActivity',
      filterOnClick: { startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Config Updates Today',
      icon: Sliders,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-500/10',
      valueKey: 'configChangesToday',
      filterOnClick: { actionType: 'scoring_config_update', startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Unique Users',
      icon: Users,
      color: 'text-violet-600 dark:text-violet-400',
      bg: 'bg-violet-500/10',
      valueKey: 'uniqueUsers',
      filterOnClick: { page: 1 },
    },
  ],
  allowedActionTypes: [
    { value: 'scoring_config_update', label: 'Config Update' },
    { value: 'scoring_config_rollback', label: 'Config Rollback' },
  ],
  emptyStateMessage: 'No scoring config events found',
};

export function ScoringConfigAuditPage() {
  return <CategoryAuditPage config={config} />;
}
