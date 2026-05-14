import { Users, Activity, UserPlus, KeyRound } from 'lucide-react';
import { format } from 'date-fns';
import { CategoryAuditPage } from './shared/CategoryAuditPage';
import type { CategoryPageConfig } from './shared/CategoryAuditPage';

const todayStr = format(new Date(), 'yyyy-MM-dd');

const config: CategoryPageConfig = {
  entityType: 'user',
  title: 'User Activity',
  description: 'Track all user-related events: logins, account changes, and access modifications.',
  pageIcon: Users,
  statCards: [
    {
      label: 'Total User Events',
      icon: Users,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-500/10',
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
      label: 'New Users Today',
      icon: UserPlus,
      color: 'text-teal-600 dark:text-teal-400',
      bg: 'bg-teal-500/10',
      valueKey: 'configChangesToday',
      filterOnClick: { actionType: 'user_create', startDate: todayStr, endDate: todayStr, page: 1 },
    },
    {
      label: 'Unique Users',
      icon: Users,
      color: 'text-violet-600 dark:text-violet-400',
      bg: 'bg-violet-500/10',
      valueKey: 'uniqueUsers',
      filterOnClick: { startDate: todayStr, endDate: todayStr, page: 1 },
    },
  ],
  allowedActionTypes: [
    { value: 'login', label: 'Login' },
    { value: 'user_create', label: 'User Create' },
    { value: 'user_update', label: 'User Update' },
    { value: 'password_changed', label: 'Password Changed' },
  ],
  emptyStateMessage: 'No user activity logs found',
};

export function UserActivityAuditPage() {
  return <CategoryAuditPage config={config} />;
}
