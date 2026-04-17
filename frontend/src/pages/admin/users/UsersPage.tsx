import React, { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AdminPageLayout } from '@/components/admin/users/AdminPageLayout';
import { PageHeader } from '@/components/admin/users/PageHeader';
import { StatsOverview } from '@/components/admin/users/StatsOverview';
import { UsersToolbar } from '@/components/admin/users/UsersToolbar';
import { UsersDataSection } from '@/components/admin/users/UsersDataSection';
import { PaginationBar } from '@/components/admin/users/PaginationBar';
import { UserDrawer } from '@/components/admin/users/UserDrawer';
import { UserDetailsPanel } from '@/components/admin/users/UserDetailsPanel';
import { EmptyState, LoadingState, ErrorState } from '@/components/admin/users/UIStates';
import { useUsers } from '@/hooks/useUsers';
import { usersService } from '@/services/users.service';
import { queryKeys } from '@/config/query-keys.config';
import { getErrorMessage, getPaginatedItems } from '@/utils/http';
import type { User, UserRole, UserStatus } from '@/types/user.types';

export function UsersPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useUsers();

  // UI state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<User | null>(null);
  const [statusConfirmAction, setStatusConfirmAction] = useState<{ user: User; action: 'deactivate' | 'suspend' } | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Toolbar state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | UserStatus>('all');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  // Get all users
  const allUsers = getPaginatedItems(data) || [];

  // Filter and search
  const filteredUsers = useMemo(() => {
    let result = [...allUsers];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (user) =>
          user.name?.toLowerCase().includes(query) ||
          user.email?.toLowerCase().includes(query)
      );
    }

    // Role filter
    if (selectedRole !== 'all') {
      result = result.filter((user) => user.role === selectedRole);
    }

    // Status filter
    if (selectedStatus !== 'all') {
      result = result.filter((user) => user.status === selectedStatus);
    }

    // Sort by name alphabetically
    result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    return result;
  }, [allUsers, searchQuery, selectedRole, selectedStatus]);

  // Pagination
  const totalPages = Math.ceil(filteredUsers.length / perPage);
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * perPage,
    currentPage * perPage
  );

  // Stats
  const activeCount = allUsers.filter((u) => u.status === 'active').length;
  const inactiveCount = allUsers.filter((u) => u.status === 'inactive').length;
  const pendingCount = allUsers.filter((u) => u.status === 'pending').length;
  const suspendedCount = allUsers.filter((u) => u.status === 'suspended').length;

  // Mutations
  const createUserMutation = useMutation({
    mutationFn: async (payload: {
      name: string;
      email: string;
      role: UserRole;
      setupMethod: 'send_email' | 'temp_password';
      requirePasswordReset?: boolean;
    }) => {
      return usersService.create({
        name: payload.name,
        email: payload.email,
        role: payload.role,
      });
    },
    onSuccess: () => {
      toast.success('Invitation sent successfully');
      setIsDrawerOpen(false);
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, 'Failed to create user'));
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      name: string;
      role: UserRole;
    }) => {
      return usersService.update(payload.id, {
        name: payload.name,
        role: payload.role,
      });
    },
    onSuccess: () => {
      toast.success('User updated');
      setIsDrawerOpen(false);
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, 'Failed to update user'));
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: string) => usersService.delete(userId),
    onSuccess: () => {
      toast.success('User deleted');
      setDeleteConfirmUser(null);
      setIsDetailsOpen(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, 'Failed to delete user'));
    },
  });

  const statusTransitionMutation = useMutation({
    mutationFn: async ({ userId, action }: { userId: string; action: 'activate' | 'deactivate' | 'suspend' | 'reactivate' }) => {
      switch (action) {
        case 'activate': return usersService.activate(userId);
        case 'deactivate': return usersService.deactivate(userId);
        case 'suspend': return usersService.suspend(userId);
        case 'reactivate': return usersService.reactivate(userId);
      }
    },
    onSuccess: (_data, variables) => {
      const labels: Record<string, string> = {
        activate: 'User activated',
        deactivate: 'User deactivated',
        suspend: 'User suspended',
        reactivate: 'User reactivated',
      };
      toast.success(labels[variables.action]);
      setIsDetailsOpen(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, 'Failed to update user status'));
    },
  });

  // Handlers
  const handleInviteClick = () => {
    setEditingUser(null);
    setIsDrawerOpen(true);
  };

  const handleRowClick = (user: User) => {
    setSelectedUser(user);
    setIsDetailsOpen(true);
  };

  const handleActionClick = (user: User, action: string) => {
    switch (action) {
      case 'view':
        setSelectedUser(user);
        setIsDetailsOpen(true);
        break;
      case 'edit':
        setEditingUser(user);
        setIsDrawerOpen(true);
        setIsDetailsOpen(false);
        break;
      case 'reset-password':
        toast.info('Password reset email will be sent to ' + user.email);
        break;
      case 'resend-invite':
        toast.info('Invite email will be resent to ' + user.email);
        break;
      case 'activate':
        statusTransitionMutation.mutate({ userId: user.id, action: 'activate' });
        break;
      case 'deactivate':
        setStatusConfirmAction({ user, action: 'deactivate' });
        break;
      case 'suspend':
        setStatusConfirmAction({ user, action: 'suspend' });
        break;
      case 'reactivate':
        statusTransitionMutation.mutate({ userId: user.id, action: 'reactivate' });
        break;
      case 'toggle-status':
        // Legacy: map to correct transition
        if (user.status === 'active') {
          statusTransitionMutation.mutate({ userId: user.id, action: 'deactivate' });
        } else if (user.status === 'inactive' || user.status === 'suspended') {
          statusTransitionMutation.mutate({ userId: user.id, action: 'reactivate' });
        } else if (user.status === 'pending') {
          statusTransitionMutation.mutate({ userId: user.id, action: 'activate' });
        }
        break;
      case 'delete':
        setDeleteConfirmUser(user);
        break;
      default:
        break;
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await usersService.exportCsv();
      toast.success('User list exported successfully');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export users'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    setIsRefreshing(false);
    toast.success('User list refreshed');
  };

  const handleDrawerSubmit = async (payload: {
    name: string;
    email: string;
    role: UserRole;
    setupMethod: 'send_email' | 'temp_password';
    requirePasswordReset?: boolean;
  }) => {
    if (editingUser) {
      await updateUserMutation.mutateAsync({
        id: editingUser.id,
        name: payload.name,
        role: payload.role,
      });
    } else {
      await createUserMutation.mutateAsync(payload);
    }
  };

  return (
    <AdminPageLayout>
      <PageHeader
        title="User Management"
        subtitle="Create admin-managed accounts for the QA team."
        onInviteClick={handleInviteClick}
        onExportClick={handleExport}
        onRefreshClick={handleRefresh}
        isLoading={isLoading || isRefreshing}
        isExporting={isExporting}
      />

      <StatsOverview
        totalUsers={allUsers.length}
        activeUsers={activeCount}
        inactiveUsers={inactiveCount}
        pendingUsers={pendingCount}
        suspendedUsers={suspendedCount}
        selectedStatus={selectedStatus}
        onStatusFilter={(status) => {
          setSelectedStatus(status);
          setCurrentPage(1);
        }}
      />

      <UsersToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedRole={selectedRole}
        onRoleChange={setSelectedRole}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
      />

      <UsersDataSection
        users={paginatedUsers}
        isLoading={isLoading}
        onRowClick={handleRowClick}
        onActionClick={handleActionClick}
        emptyState={<EmptyState onInviteClick={handleInviteClick} />}
        loadingState={<LoadingState />}
        errorState={
          error ? (
            <ErrorState
              onRetry={() =>
                queryClient.invalidateQueries({ queryKey: queryKeys.users.all })
              }
            />
          ) : undefined
        }
      />

      {filteredUsers.length > 0 && (
        <PaginationBar
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredUsers.length}
          perPage={perPage}
          onPerPageChange={(value) => {
            setPerPage(value);
            setCurrentPage(1);
          }}
          onPreviousPage={() => setCurrentPage((p) => Math.max(1, p - 1))}
          onNextPage={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
        />
      )}

      {/* Drawers and Panels */}
      <UserDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setEditingUser(null);
        }}
        editingUser={editingUser}
        onSubmit={handleDrawerSubmit}
        isSubmitting={createUserMutation.isPending || updateUserMutation.isPending}
        error={
          createUserMutation.isError
            ? getErrorMessage(createUserMutation.error, 'Failed to create user')
            : updateUserMutation.isError
              ? getErrorMessage(updateUserMutation.error, 'Failed to update user')
              : undefined
        }
      />

      <UserDetailsPanel
        user={selectedUser}
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setSelectedUser(null);
        }}
        onEdit={(user) => {
          setEditingUser(user);
          setIsDetailsOpen(false);
          setIsDrawerOpen(true);
        }}
        onResetPassword={(user) => handleActionClick(user, 'reset-password')}
        onResendInvite={(user) => handleActionClick(user, 'resend-invite')}
        onToggleStatus={(user, action) => handleActionClick(user, action || 'toggle-status')}
        onDelete={(user) => {
          setDeleteConfirmUser(user);
        }}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteConfirmUser}
        onOpenChange={(open) => { if (!open) setDeleteConfirmUser(null); }}
        title="Delete User?"
        description={`Are you sure you want to permanently delete ${deleteConfirmUser?.name ?? 'this user'}? This action cannot be undone.`}
        confirmLabel="Delete User"
        variant="destructive"
        onConfirm={() => {
          if (deleteConfirmUser?.id) {
            deleteUserMutation.mutate(deleteConfirmUser.id);
          }
        }}
        loading={deleteUserMutation.isPending}
      />

      {/* Deactivate / Suspend confirmation */}
      <ConfirmDialog
        open={!!statusConfirmAction}
        onOpenChange={(open) => { if (!open) setStatusConfirmAction(null); }}
        title={statusConfirmAction?.action === 'suspend' ? 'Suspend User?' : 'Deactivate User?'}
        description={
          statusConfirmAction?.action === 'suspend'
            ? `Are you sure you want to suspend ${statusConfirmAction?.user.name ?? 'this user'}? They will be unable to access the system.`
            : `Are you sure you want to deactivate ${statusConfirmAction?.user.name ?? 'this user'}? They will be unable to log in.`
        }
        confirmLabel={statusConfirmAction?.action === 'suspend' ? 'Suspend' : 'Deactivate'}
        variant="destructive"
        onConfirm={() => {
          if (statusConfirmAction) {
            statusTransitionMutation.mutate({
              userId: statusConfirmAction.user.id,
              action: statusConfirmAction.action,
            });
            setStatusConfirmAction(null);
          }
        }}
        loading={statusTransitionMutation.isPending}
      />
    </AdminPageLayout>
  );
}
