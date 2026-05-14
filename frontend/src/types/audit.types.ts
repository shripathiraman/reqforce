export type AuditActionType =
  | 'login'
  | 'generate'
  | 'approve'
  | 'reject'
  | 'new'
  | 'edit'
  | 'delete'
  | 'regenerate'
  | 'export'
  | 'config_change'
  | 'user_create'
  | 'user_update'
  | 'parse'
  | 'password_changed'
  | 'integration_connected'
  | 'template_create'
  | 'template_update'
  | 'template_delete'
  | 'scoring_config_update'
  | 'scoring_config_rollback';

export type AuditEntityType =
  | 'test_case'
  | 'test_step'
  | 'jira_ticket'
  | 'user'
  | 'settings'
  | 'configuration'
  | 'export'
  | 'template'
  | 'scoring_config';

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  actionType: AuditActionType;
  entityType: AuditEntityType;
  entityId: string | null;
  beforeSnapshot: Record<string, unknown> | null;
  afterSnapshot: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditStats {
  totalLogs: number;
  todayActivity: number;
  configChangesToday: number;
  uniqueUsers: number;
  availableActions: string[];
  availableRoles: string[];
  availableEntityTypes: string[];
}

export interface AuditFilters {
  page?: number;
  pageSize?: number;
  userId?: string;
  userRole?: string;
  actionType?: AuditActionType;
  entityType?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface AuditPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuditLogsResponse {
  data: AuditLog[];
  pagination: AuditPagination;
}
