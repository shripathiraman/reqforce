import { FileText, Activity, FilePlus, Users } from 'lucide-react';
import { format } from 'date-fns';
import { CategoryAuditPage } from './shared/CategoryAuditPage';
import type { CategoryPageConfig } from './shared/CategoryAuditPage';

const todayStr = format(new Date(), 'yyyy-MM-dd');

const config: CategoryPageConfig = {
  entityType: 'template',
  title: 'Template Audit',
  description: 'Track all template creation, updates, and deletions across the platform.',
  pageIcon: FileText,
  statCards: [
    {
      label: 'Total Template Events',
      icon: FileText,
      color: 'text-teal-600 dark:text-teal-400',
      bg: 'bg-teal-500/10',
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
      label: 'Templates Created Today',
      icon: FilePlus,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-500/10',
      valueKey: 'configChangesToday',
      filterOnClick: { actionType: 'template_create', startDate: todayStr, endDate: todayStr, page: 1 },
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
    { value: 'template_create', label: 'Template Create' },
    { value: 'template_update', label: 'Template Update' },
    { value: 'template_delete', label: 'Template Delete' },
  ],
  emptyStateMessage: 'No template events found',
};

export function TemplateAuditPage() {
  return <CategoryAuditPage config={config} />;
}
