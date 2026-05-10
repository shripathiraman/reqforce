/**
 * Centralized navigation configuration
 * Single source of truth for all sidebar/mobile nav items
 */

import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Ticket,
  FlaskConical,
  ListOrdered,
  Download,
  MessageSquareMore,
  ShieldCheck,
  Users,
  Link2,
  Brain,
  Wallet,
  Flag,
  BarChart3,
  ClipboardCheck,
} from 'lucide-react';
import type { UserRole } from '@/providers/AuthProvider';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  roles?: UserRole[];
  badge?: number;
}

export interface NavSection {
  id: string;
  label: string;
  icon?: LucideIcon;
  items: NavItem[];
  roles?: UserRole[];
  collapsible?: boolean;
  adminOnly?: boolean;
}

/** Grouped navigation sections for the sidebar */
export const navSections: NavSection[] = [
  {
    id: 'reports',
    label: 'Reports',
    items: [
      { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/coverage', label: 'Coverage Intelligence', icon: ShieldCheck },
      { path: '/admin/token-usage', label: 'Token Usage', icon: BarChart3, roles: ['admin'] },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      { path: '/jira-tickets', label: 'Jira Tickets', icon: Ticket },
      { path: '/generation-queue', label: 'Generation Queue', icon: ListOrdered },
      { path: '/test-cases', label: 'Test Cases', icon: FlaskConical },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    items: [
      { path: '/exports', label: 'Exports', icon: Download },
      { path: '/chatbot', label: 'Smart Helper', icon: MessageSquareMore },
      { path: '/hitl', label: 'HITL Workbench', icon: ClipboardCheck },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    adminOnly: true,
    items: [
      { path: '/audit', label: 'Audit Management', icon: ShieldCheck },
      { path: '/admin/users', label: 'User Management', icon: Users },
      { path: '/admin/jira', label: 'Jira Configuration', icon: Link2 },
      { path: '/admin/llm', label: 'LLM Orchestration', icon: Brain },
      { path: '/admin/budget', label: 'Budget', icon: Wallet },
      { path: '/admin/flags', label: 'Feature Flags', icon: Flag },
    ],
  },
];

/** Flat list of all main nav items (for backward compat & command palette) */
export const mainNavItems: NavItem[] = navSections.flatMap((s) => s.items);

/** Route label map for breadcrumbs */
export const routeLabels: Record<string, string> = {
  '/apps': 'App Launcher',
  '/dashboard': 'Dashboard',
  '/jira-tickets': 'Jira Tickets',
  '/coverage': 'Coverage Intelligence',
  '/generation-queue': 'Generation Queue',
  '/test-cases': 'Test Cases',
  '/exports': 'Exports',
  '/chatbot': 'Smart Helper',
  '/hitl': 'HITL Workbench',
  '/audit': 'Audit Management',
  '/notifications': 'Notifications',
  '/admin': 'Admin',
  '/admin/users': 'User Management',
  '/admin/jira': 'Jira Configuration',
  '/admin/llm': 'LLM Orchestration',
  '/admin/budget': 'Budget',
  '/admin/token-usage': 'Token Usage',
  '/admin/flags': 'Feature Flags',
};
