/**
 * Centralized navigation configuration
 * Single source of truth for all sidebar/mobile nav items
 */

import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Ticket,
  FlaskConical,
  ListChecks,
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
  Sliders,
  Settings2,
  FileText,
  Paintbrush,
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
      { path: '/jira-tickets', label: 'Requirements', icon: Ticket },
      { path: '/quality-rules', label: 'Quality Rules', icon: ListChecks },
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
      { path: '/hitl', label: 'Review Queue', icon: ClipboardCheck },
    ],
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    roles: ['admin'],
    items: [
      { path: '/audit', label: 'All Logs', icon: ShieldCheck },
      { path: '/audit/user-activity', label: 'User Activity', icon: Users },
      { path: '/audit/configuration', label: 'Configuration', icon: Settings2 },
      { path: '/audit/exports', label: 'Exports', icon: Download },
      { path: '/audit/templates', label: 'Templates', icon: FileText },
      { path: '/audit/scoring-config', label: 'Scoring Config', icon: Sliders },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    roles: ['admin', 'qa_lead'],
    items: [
      { path: '/admin/users', label: 'User Management', icon: Users, roles: ['admin'] },
      { path: '/admin/jira', label: 'Connector Settings', icon: Link2 },
      { path: '/admin/llm', label: 'LLM Orchestration', icon: Brain, roles: ['admin'] },
      { path: '/admin/budget', label: 'Budget', icon: Wallet, roles: ['admin'] },
      { path: '/admin/flags', label: 'Feature Flags', icon: Flag, roles: ['admin'] },
      { path: '/admin/branding', label: 'Branding', icon: Paintbrush, roles: ['admin'] },
    ],
  },
];

/** The sections and pages that a role may open */
export function getVisibleSections(role: UserRole | undefined): NavSection[] {
  const isVisible = ({ roles }: { roles?: UserRole[] }) => !roles || (!!role && roles.includes(role));
  return navSections
    .filter(isVisible)
    .map((section) => ({ ...section, items: section.items.filter(isVisible) }));
}

/** Flat list of all main nav items (for backward compat & command palette) */
export const mainNavItems: NavItem[] = navSections.flatMap((s) => s.items);

/** Route label map for breadcrumbs */
export const routeLabels: Record<string, string> = {
  '/apps': 'App Launcher',
  '/dashboard': 'Dashboard',
  '/jira-tickets': 'Requirements',
  '/quality-rules': 'Quality Rules',
  '/coverage': 'Coverage Intelligence',
  '/generation-queue': 'Generation Queue',
  '/test-cases': 'Test Cases',
  '/exports': 'Exports',
  '/chatbot': 'Smart Helper',
  '/hitl': 'Review Queue',
  '/audit': 'All Logs',
  '/audit/user-activity': 'User Activity',
  '/audit/configuration': 'Configuration',
  '/audit/exports': 'Exports Audit',
  '/audit/templates': 'Template Audit',
  '/audit/scoring-config': 'Scoring Config Audit',
  '/notifications': 'Notifications',
  '/admin': 'Admin',
  '/admin/users': 'User Management',
  '/admin/jira': 'Connector Settings',
  '/admin/llm': 'LLM Orchestration',
  '/admin/budget': 'Budget',
  '/admin/token-usage': 'Token Usage',
  '/admin/flags': 'Feature Flags',
  '/admin/branding': 'Branding',
};
