import React from 'react';
import ReactDOM from 'react-dom';
import { MoreVertical, ArrowUpDown, Eye, Pencil, KeyRound, Mail, Ban, Trash2, CheckCircle, RotateCcw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getAvatarColor } from '@/utils/avatar-colors';
import type { User } from '@/types/user.types';

interface DesktopUsersTableProps {
  users: User[];
  sortBy: string;
  onSort: (column: string) => void;
  onRowClick: (user: User) => void;
  onActionClick: (user: User, action: string) => void;
}

function RoleBadge({ role }: { role: string }) {
  const roleStyles: Record<string, { bg: string; text: string; icon: string }> = {
    admin: { bg: 'bg-cyan-50', text: 'text-cyan-700', icon: 'Admin' },
    qa_lead: { bg: 'bg-purple-50', text: 'text-purple-700', icon: 'Lead' },
    qa_tester: { bg: 'bg-blue-50', text: 'text-blue-700', icon: 'Tester' },
    viewer: { bg: 'bg-neutral-100', text: 'text-neutral-700', icon: 'Viewer' },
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

function SortableHeader({
  column,
  label,
  currentSort,
  onSort,
}: {
  column: string;
  label: string;
  currentSort: string;
  onSort: (col: string) => void;
}) {
  const isActive = currentSort === column;
  return (
    <button
      onClick={() => onSort(column)}
      className="flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all uppercase tracking-wide rounded px-1"
    >
      {label}
      {isActive && <ArrowUpDown className="h-3 w-3 text-blue-600" />}
    </button>
  );
}

export function DesktopUsersTable({
  users,
  sortBy,
  onSort,
  onRowClick,
  onActionClick,
}: DesktopUsersTableProps) {
  return (
    <table className="w-full">
        <thead className="bg-neutral-50/50 border-b border-neutral-200">
          <tr>
            <th className="px-6 py-4 text-left">
              <SortableHeader
                column="name"
                label="User"
                currentSort={sortBy}
                onSort={onSort}
              />
            </th>
            <th className="px-6 py-4 text-left">
              <SortableHeader
                column="email"
                label="Email"
                currentSort={sortBy}
                onSort={onSort}
              />
            </th>
            <th className="px-6 py-4 text-left">
              <span className="text-xs font-semibold text-neutral-600 uppercase tracking-wide">Role</span>
            </th>
            <th className="px-6 py-4 text-left">
              <span className="text-xs font-semibold text-neutral-600 uppercase tracking-wide">Status</span>
            </th>
            <th className="px-6 py-4 text-left">
              <SortableHeader
                column="last_active"
                label="Last Active"
                currentSort={sortBy}
                onSort={onSort}
              />
            </th>
            <th className="px-6 py-4 text-left">
              <SortableHeader
                column="created"
                label="Created On"
                currentSort={sortBy}
                onSort={onSort}
              />
            </th>
            <th className="px-6 py-4 text-right">
              <span className="text-xs font-semibold text-neutral-600 uppercase tracking-wide">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200">
          {users.map((user) => (
            <tr
              key={user.id}
              onClick={() => onRowClick(user)}
              className="hover:bg-neutral-50/50 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 cursor-pointer transition-colors"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onRowClick(user);
                }
              }}
            >
              <td className="px-6 py-5">
                <div className="flex items-center gap-3">
                  {/* Avatar fallback */}
                  {(() => {
                    const avatarColor = getAvatarColor(user.email || user.id);
                    return (
                      <div className={`w-9 h-9 rounded-lg ${avatarColor.bg} flex items-center justify-center text-sm font-semibold ${avatarColor.text} flex-shrink-0 shadow-sm`}>
                        {user.name?.split(' ').map((n) => n[0]).join('').toUpperCase() || 'U'}
                      </div>
                    );
                  })()}
                  <div>
                    <p className="font-medium text-neutral-900 text-sm">
                      {user.name || 'Unknown User'}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-6 py-5">
                <p className="text-neutral-600 text-sm">{user.email}</p>
              </td>
              <td className="px-6 py-5">
                <RoleBadge role={user.role} />
              </td>
              <td className="px-6 py-5">
                <StatusBadge status={user.status} />
              </td>
              <td className="px-6 py-5">
                <p className="text-neutral-500 text-sm">
                  {user.updatedAt
                    ? new Date(user.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
                    : 'Never'}
                </p>
              </td>
              <td className="px-6 py-5">
                <p className="text-neutral-500 text-sm">
                  {user.createdAt
                    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
                    : 'N/A'}
                </p>
              </td>
              <td className="px-6 py-5 text-right">
                <RowActionMenu user={user} onAction={onActionClick} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

function RowActionMenu({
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
      const menuHeight = 320; // approximate menu height
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const openUp = spaceBelow < menuHeight && rect.top > menuHeight;

      setMenuPos({
        top: openUp ? rect.top - menuHeight : rect.bottom + 4,
        left: rect.right - 200, // 200 = menu min-width, align right edge to button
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
        className="h-8 w-8 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all"
      >
        <MoreVertical className="h-4 w-4" />
      </Button>

      {open && ReactDOM.createPortal(
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, zIndex: 9999 }}
          className="bg-white border border-neutral-200 rounded-lg shadow-xl min-w-[200px] py-1 animate-in fade-in-0 zoom-in-95 duration-100"
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'view');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            <Eye className="h-4 w-4 text-neutral-500" />
            View Details
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'edit');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            <Pencil className="h-4 w-4 text-neutral-500" />
            Edit User
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAction(user, 'reset-password');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            <KeyRound className="h-4 w-4 text-neutral-500" />
            Reset Password
          </button>
          <hr className="my-1 border-neutral-200" />
          {user.status === 'pending' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAction(user, 'activate');
                setOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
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
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
              >
                <Ban className="h-4 w-4 text-neutral-500" />
                Deactivate
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onAction(user, 'suspend');
                  setOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-amber-600 hover:bg-amber-50 transition-colors"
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
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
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
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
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
