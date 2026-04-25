import React from 'react';
import ReactDOM from 'react-dom';
import { MoreVertical, Eye, Pencil, KeyRound, Mail, Ban, Trash2, CheckCircle, RotateCcw, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getAvatarColor } from '@/utils/avatar-colors';
import type { User } from '@/types/user.types';

interface MobileUserCardsProps {
  users: User[];
  onCardClick: (user: User) => void;
  onActionClick: (user: User, action: string) => void;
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

function CardActionMenu({
  user,
  onAction,
}: {
  user: User;
  onAction: (user: User, action: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [menuPos, setMenuPos] = React.useState({ top: 0, left: 0 });
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        buttonRef.current && !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleScroll() {
      setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const menuHeight = 320;
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const openUp = spaceBelow < menuHeight && rect.top > menuHeight;

      setMenuPos({
        top: openUp ? rect.top - menuHeight : rect.bottom + 4,
        left: rect.right - 200,
      });
    }
    setOpen(!open);
  };

  return (
    <div className="relative">
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon"
        onClick={handleToggle}
        aria-label={`Actions for ${user.name}`}
        className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 active:scale-95 transition-all"
      >
        <MoreVertical className="h-4 w-4" />
      </Button>

      {open && ReactDOM.createPortal(
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, zIndex: 9999 }}
          className="bg-popover border border-border rounded-lg shadow-xl min-w-[200px] py-1 animate-in fade-in-0 zoom-in-95 duration-100"
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'view');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors"
          >
            <Eye className="h-4 w-4 text-muted-foreground" />
            View Details
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'edit');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors"
          >
            <Pencil className="h-4 w-4 text-muted-foreground" />
            Edit User
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'reset-password');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors"
          >
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            Reset Password
          </button>
          <hr className="my-1 border-border" />
          {user.status === 'pending' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAction(user, 'activate');
                setOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors"
            >
              <CheckCircle className="h-4 w-4 text-emerald-500" />
              Activate
            </button>
          )}
          {user.status === 'active' && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onAction(user, 'deactivate');
                  setOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors"
              >
                <Ban className="h-4 w-4 text-muted-foreground" />
                Deactivate
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onAction(user, 'suspend');
                  setOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-amber-600 hover:bg-amber-500/10 transition-colors"
              >
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                Suspend
              </button>
            </>
          )}
          {(user.status === 'inactive' || user.status === 'suspended') && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAction(user, 'reactivate');
                setOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors"
            >
              <RotateCcw className="h-4 w-4 text-blue-500" />
              Reactivate
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'delete');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="h-4 w-4 text-red-500" />
            Delete User
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}

export function MobileUserCards({
  users,
  onCardClick,
  onActionClick,
}: MobileUserCardsProps) {
  return (
    <div className="space-y-3">
      {users.map((user) => (
        <div
          key={user.id}
          onClick={() => onCardClick(user)}
          className="bg-card border border-border rounded-xl p-5 cursor-pointer hover:border-primary/50 hover:shadow-sm focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 transition-all"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onCardClick(user);
            }
          }}
        >
          {/* Top row: avatar, name/email, menu */}
          <div className="flex items-start gap-3 mb-4">
            {(() => {
              const avatarColor = getAvatarColor(user.email || user.id);
              return (
                <div className={`w-11 h-11 rounded-lg ${avatarColor.bg} flex items-center justify-center text-sm font-semibold ${avatarColor.text} flex-shrink-0 shadow-sm`}>
                  {user.name?.split(' ').map((n) => n[0]).join('').toUpperCase() || 'U'}
                </div>
              );
            })()}
            <div className="flex-1 min-w-0">
              <p className="font-medium text-foreground text-sm">
                {user.name || 'Unknown User'}
              </p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
            <CardActionMenu user={user} onAction={onActionClick} />
          </div>

          {/* Middle row: role and status badges */}
          <div className="flex items-center gap-2 mb-4">
            <RoleBadge role={user.role} />
            <StatusBadge status={user.status} />
          </div>

          {/* Bottom row: timestamps */}
          <div className="flex justify-between text-xs text-muted-foreground border-t border-border pt-3">
            <span>
              Created:{' '}
              {user.createdAt
                ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                : 'N/A'}
            </span>
            <span>
              Active:{' '}
              {user.updatedAt
                ? new Date(user.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                : 'Never'}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
