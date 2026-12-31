/**
 * User and authentication related types
 */

export type UserRole = 'admin' | 'qa_lead' | 'qa_tester' | 'viewer';

export type Permission = 
  | 'view_dashboard'
  | 'view_tickets'
  | 'view_generation_queue'
  | 'view_test_cases'
  | 'view_exports'
  | 'edit_test_cases'
  | 'approve_test_cases'
  | 'reject_test_cases'
  | 'regenerate_test_cases'
  | 'trigger_generation'
  | 'bulk_approve'
  | 'bulk_reject'
  | 'bulk_regenerate'
  | 'export_test_cases'
  | 'use_chatbot'
  | 'view_budget'
  | 'manage_users'
  | 'configure_jira'
  | 'configure_llm'
  | 'configure_budget';

export type UserStatus = 'pending' | 'active' | 'inactive' | 'suspended' | 'deleted';

export interface User {
  id: string;
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  role: UserRole;
  avatar?: string;
  status: UserStatus;
  createdAt?: string;
  updatedAt?: string;
}

/** How long the session lasts if nothing happens, and at most */
export interface SessionLimits {
  idleSecondsLeft: number;
  secondsLeft: number;
}

export interface AuthResponse {
  accessToken?: string;
  session?: SessionLimits;
  user?: User;
  mustChangePassword?: boolean;
  userId?: string;
  changePasswordToken?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials extends LoginCredentials {
  name: string;
}

export interface ForgotPasswordCredentials {
  email: string;
}

export type UserPermissions = Record<UserRole, Permission[]>;
