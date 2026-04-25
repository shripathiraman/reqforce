import React from 'react';
import { Users, UserCheck, UserX, Clock, ShieldAlert } from 'lucide-react';
import type { UserStatus } from '@/types/user.types';

interface StatCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  context?: string;
  isSelected?: boolean;
  onClick?: () => void;
}

function StatCard({ icon: Icon, label, value, context, isSelected, onClick }: StatCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`bg-card border rounded-xl p-4 hover:border-border hover:shadow-sm transition-all text-left w-full ${
        isSelected
          ? 'border-primary ring-2 ring-primary/10 shadow-sm'
          : 'border-border'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`p-2.5 rounded-lg flex-shrink-0 ${
          isSelected
            ? 'bg-gradient-to-br from-primary/20 to-primary/30 dark:from-primary/30 dark:to-primary/40'
            : 'bg-gradient-to-br from-primary/5 to-primary/15 dark:from-primary/10 dark:to-primary/20'
        }`}>
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">{label}</p>
          <p className="text-xl font-bold text-foreground">
            {value}
          </p>
          {context && (
            <p className="text-xs text-muted-foreground mt-1">{context}</p>
          )}
        </div>
      </div>
    </button>
  );
}

interface StatsOverviewProps {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  pendingUsers: number;
  suspendedUsers: number;
  selectedStatus?: 'all' | UserStatus;
  onStatusFilter?: (status: 'all' | UserStatus) => void;
}

export function StatsOverview({
  totalUsers,
  activeUsers,
  inactiveUsers,
  pendingUsers,
  suspendedUsers,
  selectedStatus = 'all',
  onStatusFilter,
}: StatsOverviewProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-5">
      <StatCard
        icon={Users}
        label="Total Users"
        value={totalUsers}
        isSelected={selectedStatus === 'all'}
        onClick={() => onStatusFilter?.('all')}
      />
      <StatCard
        icon={UserCheck}
        label="Active"
        value={activeUsers}
        context={totalUsers > 0 ? `${Math.round((activeUsers / totalUsers) * 100)}%` : '0%'}
        isSelected={selectedStatus === 'active'}
        onClick={() => onStatusFilter?.('active')}
      />
      <StatCard
        icon={UserX}
        label="Inactive"
        value={inactiveUsers}
        context={totalUsers > 0 ? `${Math.round((inactiveUsers / totalUsers) * 100)}%` : '0%'}
        isSelected={selectedStatus === 'inactive'}
        onClick={() => onStatusFilter?.('inactive')}
      />
      <StatCard
        icon={Clock}
        label="Pending"
        value={pendingUsers}
        isSelected={selectedStatus === 'pending'}
        onClick={() => onStatusFilter?.('pending')}
      />
      <StatCard
        icon={ShieldAlert}
        label="Suspended"
        value={suspendedUsers}
        isSelected={selectedStatus === 'suspended'}
        onClick={() => onStatusFilter?.('suspended')}
      />
    </div>
  );
}
