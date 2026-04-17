import React from 'react';
import { DesktopUsersTable } from './DesktopUsersTable';
import { MobileUserCards } from './MobileUserCards';
import type { User } from '@/types/user.types';

interface UsersDataSectionProps {
  users: User[];
  isLoading: boolean;
  onRowClick: (user: User) => void;
  onActionClick: (user: User, action: string) => void;
  emptyState?: React.ReactNode;
  loadingState?: React.ReactNode;
  errorState?: React.ReactNode;
}

export function UsersDataSection({
  users,
  isLoading,
  onRowClick,
  onActionClick,
  emptyState,
  loadingState,
  errorState,
}: UsersDataSectionProps) {
  if (errorState) {
    return <div className="bg-white border border-neutral-200 rounded-xl p-8 shadow-sm">{errorState}</div>;
  }

  if (isLoading && loadingState) {
    return <div className="bg-white border border-neutral-200 rounded-xl p-8 shadow-sm">{loadingState}</div>;
  }

  if (users.length === 0 && emptyState) {
    return <div className="bg-white border border-neutral-200 rounded-xl p-8 shadow-sm">{emptyState}</div>;
  }

  return (
    <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-sm">
      {/* Desktop table - hidden on mobile/tablet */}
      <div className="hidden lg:block">
        <DesktopUsersTable
          users={users}
          sortBy="name"
          onSort={() => {}}
          onRowClick={onRowClick}
          onActionClick={onActionClick}
        />
      </div>

      {/* Mobile/tablet cards - hidden on desktop */}
      <div className="lg:hidden p-5">
        <MobileUserCards
          users={users}
          onCardClick={onRowClick}
          onActionClick={onActionClick}
        />
      </div>
    </div>
  );
}
