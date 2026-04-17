import React from 'react';
import { Search, Filter } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { UserRole, UserStatus } from '@/types/user.types';

interface UsersToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedRole: UserRole | 'all';
  onRoleChange: (role: UserRole | 'all') => void;
  selectedStatus: 'all' | UserStatus;
  onStatusChange: (status: 'all' | UserStatus) => void;
  onMoreFiltersClick?: () => void;
}

export function UsersToolbar({
  searchQuery,
  onSearchChange,
  selectedRole,
  onRoleChange,
  selectedStatus,
  onStatusChange,
  onMoreFiltersClick,
}: UsersToolbarProps) {
  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Search input */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
          <Input
            placeholder="Search by name or email..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-10 h-10 border-neutral-200 text-sm bg-white rounded-lg hover:border-neutral-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none"
          />
        </div>

        {/* Role filter */}
        <Select value={selectedRole} onValueChange={(value) => onRoleChange(value as UserRole | 'all')}>
          <SelectTrigger className="w-full sm:w-40 h-10 border-neutral-200 text-sm rounded-lg hover:border-neutral-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none">
            <SelectValue placeholder="Filter by role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="qa_lead">QA Lead</SelectItem>
            <SelectItem value="qa_tester">QA Tester</SelectItem>
            <SelectItem value="viewer">Viewer</SelectItem>
          </SelectContent>
        </Select>

        {/* Status filter */}
        <Select value={selectedStatus} onValueChange={(value) => onStatusChange(value as 'all' | UserStatus)}>
          <SelectTrigger className="w-full sm:w-40 h-10 border-neutral-200 text-sm rounded-lg hover:border-neutral-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
          </SelectContent>
        </Select>

        {/* More filters button (optional) */}
        {onMoreFiltersClick && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onMoreFiltersClick}
            className="text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100"
          >
            <Filter className="h-4 w-4 mr-2" />
            More
          </Button>
        )}
      </div>
    </div>
  );
}
