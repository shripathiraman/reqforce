import React from 'react';
import { X, Pencil, KeyRound, Mail, Power, Trash2, CheckCircle, Ban, RotateCcw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getAvatarColor } from '@/utils/avatar-colors';
import type { User } from '@/types/user.types';

interface UserDetailsPanelProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (user: User) => void;
  onResetPassword: (user: User) => void;
  onResendInvite: (user: User) => void;
  onToggleStatus: (user: User, action?: string) => void;
  onDelete: (user: User) => void;
}

function getRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `about ${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  if (diffHours < 24) return `about ${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function RoleBadge({ role }: { role: string }) {
  const roleStyles: Record<string, { bg: string; text: string }> = {
    admin: { bg: 'bg-cyan-50', text: 'text-cyan-700' },
    qa_lead: { bg: 'bg-purple-50', text: 'text-purple-700' },
    qa_tester: { bg: 'bg-blue-50', text: 'text-blue-700' },
    viewer: { bg: 'bg-neutral-100', text: 'text-neutral-700' },
  };

  const style = roleStyles[role] || roleStyles.viewer;
  const label = role.replace('_', ' ').charAt(0).toUpperCase() + role.replace('_', ' ').slice(1);

  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${style.bg} ${style.text}`}>
      {label}
    </span>
  );
}

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;

  const statusStyles: Record<string, { bg: string; text: string; dot: string }> = {
    active: { bg: 'bg-white', text: 'text-neutral-700', dot: 'bg-emerald-500' },
    inactive: { bg: 'bg-white', text: 'text-neutral-700', dot: 'bg-neutral-400' },
    pending: { bg: 'bg-amber-50', text: 'text-amber-700', dot: 'bg-amber-500' },
    suspended: { bg: 'bg-rose-50', text: 'text-rose-700', dot: 'bg-rose-500' },
    deleted: { bg: 'bg-red-50', text: 'text-red-700', dot: 'bg-red-500' },
  };

  const style = statusStyles[status] || statusStyles.inactive;

  return (
    <span className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium ${style.bg} ${style.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function UserDetailsPanel({
  user,
  isOpen,
  onClose,
  onEdit,
  onResetPassword,
  onResendInvite,
  onToggleStatus,
  onDelete,
}: UserDetailsPanelProps) {
  if (!isOpen || !user) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 z-40 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 motion-reduce:opacity-50"
        onClick={onClose}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      />

      {/* Panel */}
      <div className="fixed inset-0 lg:inset-auto lg:right-0 lg:top-0 lg:bottom-0 lg:w-[420px] bg-white z-50 flex flex-col overflow-y-auto motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-300 lg:motion-safe:duration-200">
        {/* Header */}
        <div className="border-b border-neutral-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900">User Details</h2>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-neutral-100 rounded-lg transition-colors text-neutral-500 hover:text-neutral-700"
            aria-label="Close panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {/* User header - horizontal layout */}
          <div className="flex items-center gap-4 mb-6">
            {(() => {
              const avatarColor = getAvatarColor(user.email || user.id);
              return (
                <div className={`w-12 h-12 rounded-full ${avatarColor.bg} flex items-center justify-center text-base font-semibold ${avatarColor.text} flex-shrink-0`}>
                  {user.name?.split(' ').map((n) => n[0]).join('').toUpperCase() || 'U'}
                </div>
              );
            })()}
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-neutral-900 truncate">{user.name}</h3>
              <p className="text-sm text-neutral-500 truncate">{user.email}</p>
            </div>
          </div>

          {/* Role & Status - 2 column grid */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-xs text-neutral-500 mb-1.5">Role</p>
              <RoleBadge role={user.role} />
            </div>
            <div>
              <p className="text-xs text-neutral-500 mb-1.5">Status</p>
              <StatusBadge status={user.status} />
            </div>
          </div>

          {/* Last Active & Created - 2 column grid */}
          <div className="grid grid-cols-2 gap-4 mb-8 pb-6 border-b border-neutral-200">
            <div>
              <p className="text-xs text-neutral-500 mb-1">Last Active</p>
              <p className="text-sm font-medium text-neutral-900">
                {user.updatedAt
                  ? getRelativeTime(new Date(user.updatedAt))
                  : 'Never'}
              </p>
            </div>
            <div>
              <p className="text-xs text-neutral-500 mb-1">Created</p>
              <p className="text-sm font-medium text-neutral-900">
                {user.createdAt
                  ? new Date(user.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                  : 'N/A'}
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div>
            <h4 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-4">Quick Actions</h4>
            <div className="space-y-1">
              <button
                onClick={() => onEdit(user)}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 rounded-lg transition-colors"
              >
                <Pencil className="h-4 w-4 text-neutral-400" />
                Edit User
              </button>
              <button
                onClick={() => onResetPassword(user)}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 rounded-lg transition-colors"
              >
                <KeyRound className="h-4 w-4 text-neutral-400" />
                Reset Password
              </button>
              {user.status === 'pending' && (
                <button
                  onClick={() => onToggleStatus(user, 'activate')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                >
                  <CheckCircle className="h-4 w-4 text-emerald-500" />
                  Activate User
                </button>
              )}
              {user.status === 'active' && (
                <>
                  <button
                    onClick={() => onToggleStatus(user, 'deactivate')}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 rounded-lg transition-colors"
                  >
                    <Ban className="h-4 w-4 text-neutral-400" />
                    Deactivate User
                  </button>
                  <button
                    onClick={() => onToggleStatus(user, 'suspend')}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                  >
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                    Suspend User
                  </button>
                </>
              )}
              {(user.status === 'inactive' || user.status === 'suspended') && (
                <button
                  onClick={() => onToggleStatus(user, 'reactivate')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <RotateCcw className="h-4 w-4 text-blue-500" />
                  Reactivate User
                </button>
              )}
              <button
                onClick={() => onDelete(user)}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <Trash2 className="h-4 w-4 text-red-400" />
                Delete User
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
