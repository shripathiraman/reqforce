import { X, Pencil, KeyRound, Mail, Power, Trash2, CheckCircle, Ban, RotateCcw, ShieldAlert, ChevronUp, ChevronDown, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { getAvatarColor } from '@/utils/avatar-colors';
import type { User } from '@/types/user.types';
import { cn } from '@/utils/cn';

interface UserDetailsPanelProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (user: User) => void;
  onResetPassword: (user: User) => void;
  onResendInvite: (user: User) => void;
  onToggleStatus: (user: User, action?: string) => void;
  onDelete: (user: User) => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  hasPrev?: boolean;
  hasNext?: boolean;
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
    admin: { bg: 'bg-cyan-50 dark:bg-cyan-900/20', text: 'text-cyan-700 dark:text-cyan-400' },
    qa_lead: { bg: 'bg-purple-50 dark:bg-purple-900/20', text: 'text-purple-700 dark:text-purple-400' },
    qa_tester: { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-700 dark:text-blue-400' },
    viewer: { bg: 'bg-neutral-100 dark:bg-neutral-800', text: 'text-neutral-700 dark:text-neutral-300' },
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
    active: { bg: 'bg-background', text: 'text-foreground', dot: 'bg-emerald-500' },
    inactive: { bg: 'bg-background', text: 'text-foreground', dot: 'bg-neutral-400' },
    pending: { bg: 'bg-amber-50 dark:bg-amber-900/20', text: 'text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' },
    suspended: { bg: 'bg-rose-50 dark:bg-rose-900/20', text: 'text-rose-700 dark:text-rose-400', dot: 'bg-rose-500' },
    deleted: { bg: 'bg-red-50 dark:bg-red-900/20', text: 'text-red-700 dark:text-red-400', dot: 'bg-red-500' },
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
  onNavigate,
  hasPrev = false,
  hasNext = false,
}: UserDetailsPanelProps) {
  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl flex flex-col p-0 gap-0 overflow-hidden"
        hideCloseButton
      >
        <SheetHeader className="sr-only">
          <SheetTitle>User Management Detail</SheetTitle>
          <SheetDescription>View and manage detailed information for this user.</SheetDescription>
        </SheetHeader>

        {user ? (
          <div className="flex flex-col h-full overflow-hidden">
            {/* Standard Header Row 1 */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasPrev || !onNavigate}
                    onClick={() => hasPrev && onNavigate && onNavigate('prev')}
                    title="Previous record"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasNext || !onNavigate}
                    onClick={() => hasNext && onNavigate && onNavigate('next')}
                    title="Next record"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mx-auto text-sm font-bold text-foreground">
                  User Management Detail
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={onClose}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Standard Header Row 2 */}
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="flex items-center gap-3 overflow-hidden">
                  <h3 className="text-[13px] font-bold text-foreground truncate">
                    {user.name}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <RoleBadge role={user.role} />
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={user.status} />
                </div>
              </div>

              {/* Sub-header info */}
              <div className="px-6 pb-4">
                <p className="text-xs font-mono text-muted-foreground text-center truncate">
                  User ID: {user.id}
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6 pb-20">
              {/* User Avatar & Info Card */}
              <div className="flex items-center gap-4 mb-8 bg-muted/30 p-4 rounded-xl border">
                {(() => {
                  const avatarColor = getAvatarColor(user.email || user.id);
                  return (
                    <div className={cn(`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold flex-shrink-0 shadow-sm shadow-black/5`, avatarColor.bg, avatarColor.text)}>
                      {user.name?.split(' ').map((n) => n[0]).join('').toUpperCase() || 'U'}
                    </div>
                  );
                })()}
                <div className="min-w-0">
                  <h4 className="text-base font-semibold text-foreground truncate">{user.name}</h4>
                  <p className="text-sm text-muted-foreground truncate flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5" />
                    {user.email}
                  </p>
                </div>
              </div>

              {/* Detail Grid */}
              <div className="grid grid-cols-2 gap-6 mb-8 border-b pb-6">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Last Active</p>
                  <p className="text-sm font-medium text-foreground">
                    {user.updatedAt
                      ? getRelativeTime(new Date(user.updatedAt))
                      : 'Never'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Created On</p>
                  <p className="text-sm font-medium text-foreground">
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

              {/* Quick Actions Section */}
              <div>
                <h4 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Account Management</h4>
                <div className="grid gap-2">
                  <button
                    onClick={() => onEdit(user)}
                    className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-foreground hover:bg-accent rounded-xl transition-all border border-border bg-card hover:shadow-sm"
                  >
                    <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
                      <Pencil className="h-4 w-4" />
                    </div>
                    <div className="text-left">
                      <p className="font-semibold">Edit Information</p>
                      <p className="text-[10px] text-muted-foreground">Update profile and role</p>
                    </div>
                  </button>

                  <button
                    onClick={() => onResetPassword(user)}
                    className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-foreground hover:bg-accent rounded-xl transition-all border border-border bg-card hover:shadow-sm"
                  >
                    <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div className="text-left">
                      <p className="font-semibold">Reset Password</p>
                      <p className="text-[10px] text-muted-foreground">Send temporary credentials</p>
                    </div>
                  </button>

                  {user.status === 'pending' && (
                    <button
                      onClick={() => onToggleStatus(user, 'activate')}
                      className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 rounded-xl transition-all border border-emerald-100 dark:border-emerald-900/30 bg-emerald-50/30 dark:bg-emerald-900/10 hover:shadow-sm"
                    >
                      <div className="h-8 w-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                        <CheckCircle className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">Activate Account</p>
                        <p className="text-[10px] text-emerald-600/60 dark:text-emerald-400/60">Grant immediate access</p>
                      </div>
                    </button>
                  )}

                  {user.status === 'active' && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => onToggleStatus(user, 'deactivate')}
                        className="flex items-center gap-3 px-3 py-3 text-sm font-medium text-foreground hover:bg-accent rounded-xl transition-all border border-border bg-card shadow-none"
                      >
                        <Ban className="h-4 w-4 text-muted-foreground" />
                        <span>Deactivate</span>
                      </button>
                      <button
                        onClick={() => onToggleStatus(user, 'suspend')}
                        className="flex items-center gap-3 px-3 py-3 text-sm font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 rounded-xl transition-all border border-amber-100 dark:border-amber-900/30 bg-amber-50/30 dark:bg-amber-900/10 shadow-none"
                      >
                        <ShieldAlert className="h-4 w-4 text-amber-500" />
                        <span>Suspend</span>
                      </button>
                    </div>
                  )}

                  {(user.status === 'inactive' || user.status === 'suspended') && (
                    <button
                      onClick={() => onToggleStatus(user, 'reactivate')}
                      className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-500/10 rounded-xl transition-all border border-blue-100 dark:border-blue-900/30 bg-blue-50/30 dark:bg-blue-900/10 hover:shadow-sm"
                    >
                      <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-600">
                        <RotateCcw className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">Reactivate User</p>
                        <p className="text-[10px] text-blue-600/60 dark:text-blue-400/60">Restore account access</p>
                      </div>
                    </button>
                  )}

                  <div className="pt-4 mt-4 border-t">
                    <button
                      onClick={() => onDelete(user)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-xl transition-all border border-red-100 dark:border-red-900/30 bg-red-50/30 dark:bg-red-900/10 hover:shadow-sm"
                    >
                      <div className="h-8 w-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">Delete Account</p>
                        <p className="text-[10px] text-red-600/60 dark:text-red-400/60">Permanent removal</p>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground p-6 text-center">
            <div className="space-y-2">
              <Users className="h-10 w-10 mx-auto opacity-20" />
              <p>No user selected.</p>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
