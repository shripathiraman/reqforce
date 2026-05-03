import React from 'react';
import ReactDOM from 'react-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { MoreVertical, Eye, Pencil, KeyRound, Ban, Trash2, CheckCircle, RotateCcw, ShieldAlert } from 'lucide-react';
import { DataTable } from '@/components/shared/DataTable';
import { MobileUserCards } from './MobileUserCards';
import { Button } from '@/components/ui/button';
import { getAvatarColor } from '@/utils/avatar-colors';
import type { User } from '@/types/user.types';

function RoleBadge({ role }: { role: string }) {
  const styles: Record<string, { bg: string; text: string }> = {
    admin: { bg: 'bg-cyan-50 dark:bg-cyan-900/20', text: 'text-cyan-700 dark:text-cyan-400' },
    qa_lead: { bg: 'bg-purple-50 dark:bg-purple-900/20', text: 'text-purple-700 dark:text-purple-400' },
    qa_tester: { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-700 dark:text-blue-400' },
    viewer: { bg: 'bg-neutral-100 dark:bg-neutral-800', text: 'text-neutral-700 dark:text-neutral-300' },
  };
  const s = styles[role] || styles.viewer;
  const label = role.replace('_', ' ').replace(/^\w/, (c) => c.toUpperCase());
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${s.bg} ${s.text}`}>
      {label}
    </span>
  );
}

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  const styles: Record<string, { bg: string; text: string; dot: string }> = {
    active: { bg: 'bg-white dark:bg-neutral-800', text: 'text-neutral-700 dark:text-neutral-200', dot: 'bg-emerald-500' },
    inactive: { bg: 'bg-white dark:bg-neutral-800', text: 'text-neutral-700 dark:text-neutral-200', dot: 'bg-neutral-400' },
    pending: { bg: 'bg-amber-50 dark:bg-amber-900/20', text: 'text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' },
    suspended: { bg: 'bg-rose-50 dark:bg-rose-900/20', text: 'text-rose-700 dark:text-rose-400', dot: 'bg-rose-500' },
    deleted: { bg: 'bg-red-50 dark:bg-red-900/20', text: 'text-red-700 dark:text-red-400', dot: 'bg-red-500' },
  };
  const s = styles[status] || styles.inactive;
  return (
    <span className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium ${s.bg} ${s.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function RowActionMenu({ user, onAction }: { user: User; onAction: (user: User, action: string) => void }) {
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
      ) setOpen(false);
    }
    function handleScroll() { setOpen(false); }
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
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < menuHeight && rect.top > menuHeight;
      setMenuPos({ top: openUp ? rect.top - menuHeight : rect.bottom + 4, left: rect.right - 200 });
    }
    setOpen(!open);
  };

  const action = (name: string) => (e: React.MouseEvent) => { e.stopPropagation(); onAction(user, name); setOpen(false); };

  return (
    <div className="relative flex justify-end">
      <Button ref={buttonRef} variant="ghost" size="icon" onClick={handleToggle}
        aria-label={`Actions for ${user.name}`}
        className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted">
        <MoreVertical className="h-4 w-4" />
      </Button>
      {open && ReactDOM.createPortal(
        <div ref={menuRef} style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, zIndex: 9999 }}
          className="bg-popover border border-border rounded-lg shadow-xl min-w-[200px] py-1 animate-in fade-in-0 zoom-in-95 duration-100">
          <button onClick={action('view')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors">
            <Eye className="h-4 w-4 text-muted-foreground" /> View Details
          </button>
          <button onClick={action('edit')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors">
            <Pencil className="h-4 w-4 text-muted-foreground" /> Edit User
          </button>
          <button onClick={action('reset-password')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors">
            <KeyRound className="h-4 w-4 text-muted-foreground" /> Reset Password
          </button>
          <hr className="my-1 border-border" />
          {user.status === 'pending' && (
            <button onClick={action('activate')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors">
              <CheckCircle className="h-4 w-4 text-emerald-500" /> Activate
            </button>
          )}
          {user.status === 'active' && (
            <>
              <button onClick={action('deactivate')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors">
                <Ban className="h-4 w-4 text-muted-foreground" /> Deactivate
              </button>
              <button onClick={action('suspend')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-amber-600 hover:bg-amber-500/10 transition-colors">
                <ShieldAlert className="h-4 w-4 text-amber-500" /> Suspend
              </button>
            </>
          )}
          {(user.status === 'inactive' || user.status === 'suspended') && (
            <button onClick={action('reactivate')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-popover-foreground hover:bg-muted transition-colors">
              <RotateCcw className="h-4 w-4 text-blue-500" /> Reactivate
            </button>
          )}
          <button onClick={action('delete')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-500/10 transition-colors">
            <Trash2 className="h-4 w-4 text-red-500" /> Delete User
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}

function buildColumns(onActionClick: (user: User, action: string) => void): ColumnDef<User>[] {
  return [
    {
      accessorKey: 'name',
      header: 'User',
      cell: ({ row }) => {
        const user = row.original;
        const avatarColor = getAvatarColor(user.email || user.id);
        return (
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg ${avatarColor.bg} flex items-center justify-center text-sm font-semibold ${avatarColor.text} flex-shrink-0 shadow-sm`}>
              {user.name?.split(' ').map((n) => n[0]).join('').toUpperCase() || 'U'}
            </div>
            <p className="font-medium text-sm">{user.name || 'Unknown User'}</p>
          </div>
        );
      },
    },
    {
      accessorKey: 'email',
      header: 'Email',
      cell: ({ row }) => <p className="text-sm text-muted-foreground">{row.original.email}</p>,
    },
    {
      accessorKey: 'role',
      header: 'Role',
      cell: ({ row }) => <RoleBadge role={row.original.role} />,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'updatedAt',
      header: 'Last Active',
      cell: ({ row }) => (
        <p className="text-sm text-muted-foreground">
          {row.original.updatedAt
            ? new Date(row.original.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
            : 'Never'}
        </p>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Created On',
      cell: ({ row }) => (
        <p className="text-sm text-muted-foreground">
          {row.original.createdAt
            ? new Date(row.original.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
            : 'N/A'}
        </p>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      enableSorting: false,
      cell: ({ row }) => <RowActionMenu user={row.original} onAction={onActionClick} />,
      size: 60,
    },
  ];
}

interface UsersDataSectionProps {
  users: User[];
  isLoading: boolean;
  onRowClick: (user: User) => void;
  onActionClick: (user: User, action: string) => void;
  emptyState?: React.ReactNode;
  loadingState?: React.ReactNode;
  errorState?: React.ReactNode;
  // Pagination props
  currentPage?: number;
  pageSize?: number;
  totalCount?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  manualPagination?: boolean;
}

export function UsersDataSection({
  users,
  isLoading,
  onRowClick,
  onActionClick,
  emptyState,
  loadingState,
  errorState,
  currentPage,
  pageSize,
  totalCount,
  totalPages,
  onPageChange,
  onPageSizeChange,
  manualPagination,
}: UsersDataSectionProps) {
  const columns = React.useMemo(() => buildColumns(onActionClick), [onActionClick]);

  if (errorState) {
    return <div className="bg-card border border-border rounded-xl p-8 shadow-sm">{errorState}</div>;
  }

  if (isLoading && loadingState) {
    return <div className="bg-card border border-border rounded-xl p-8 shadow-sm">{loadingState}</div>;
  }

  if (users.length === 0 && !isLoading && emptyState) {
    return <div className="bg-card border border-border rounded-xl p-8 shadow-sm">{emptyState}</div>;
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
      {/* Desktop — DataTable handles pagination + sorting */}
      <div className="hidden lg:block px-2 py-2">
        <DataTable
          columns={columns}
          data={users}
          isLoading={isLoading}
          onRowClick={onRowClick}
          currentPage={currentPage}
          pageSize={pageSize}
          totalCount={totalCount}
          totalPages={totalPages}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          manualPagination={manualPagination}
        />
      </div>

      {/* Mobile/tablet cards */}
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
