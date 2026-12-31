import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  ShieldCheck,
  Ticket,
  ListChecks,
  ListOrdered,
  ClipboardCheck,
  FlaskConical,
  Download,
  MessageSquareMore,
  Settings2,
  Users,
  Link2,
  Brain,
  Wallet,
  Flag,
  BarChart3,
  Activity,
  Sliders,
  FileText,
  Paintbrush,
} from 'lucide-react';
import type { UserRole } from '@/providers/AuthProvider';

export interface AppNavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  allowedRoles?: UserRole[];
}

export interface AppDefinition {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Empty array = visible to all authenticated roles */
  allowedRoles: UserRole[];
  /** If set, tile opens this URL in a new tab instead of navigating */
  href?: string;
  /** Path prefixes used to detect which app is active from the URL */
  matchPaths: string[];
  navItems: AppNavItem[];
}

/** Find which app owns the current pathname (longest prefix wins) */
export function getActiveApp(pathname: string): AppDefinition | undefined {
  let best: AppDefinition | undefined;
  let bestLen = -1;
  for (const app of APPS) {
    for (const m of app.matchPaths) {
      if ((pathname === m || pathname.startsWith(m + '/')) && m.length > bestLen) {
        best = app;
        bestLen = m.length;
      }
    }
  }
  return best;
}

/** The pages of an app that a role may open */
export function getVisibleNavItems(app: AppDefinition, role: UserRole): AppNavItem[] {
  return app.navItems.filter((item) => !item.allowedRoles || item.allowedRoles.includes(role));
}

/** Returns the first nav item path accessible to the user's role, or the href for external apps */
export function getAppEntryPath(app: AppDefinition, role: UserRole): string {
  if (app.href) return app.href;
  return getVisibleNavItems(app, role)[0]?.path ?? '/apps';
}

export const APPS: AppDefinition[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'KPIs, analytics and coverage overview',
    icon: LayoutDashboard,
    allowedRoles: [],
    matchPaths: ['/dashboard', '/coverage', '/admin/token-usage'],
    navItems: [
      { path: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { path: '/coverage', label: 'Coverage Intelligence', icon: ShieldCheck },
      { path: '/admin/token-usage', label: 'Token Usage', icon: BarChart3, allowedRoles: ['admin'] },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    description: 'Jira sync, HITL reviews and test generation pipeline',
    icon: Ticket,
    allowedRoles: [],
    matchPaths: ['/jira-tickets', '/quality-rules', '/hitl', '/generation-queue', '/test-cases', '/exports'],
    navItems: [
      { path: '/jira-tickets', label: 'Requirements', icon: Ticket },
      { path: '/quality-rules', label: 'Quality Rules', icon: ListChecks },
      { path: '/hitl', label: 'Review Queue', icon: ClipboardCheck },
      { path: '/generation-queue', label: 'Generation Queue', icon: ListOrdered },
      { path: '/test-cases', label: 'Test Cases', icon: FlaskConical },
      { path: '/exports', label: 'Exports', icon: Download },
    ],
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    description: 'Smart helper and AI-powered chatbot',
    icon: MessageSquareMore,
    allowedRoles: [],
    matchPaths: ['/chatbot'],
    navItems: [
      { path: '/chatbot', label: 'Smart Helper', icon: MessageSquareMore },
    ],
  },
  {
    id: 'audit',
    label: 'Audit & Compliance',
    description: 'Audit logs and compliance reporting',
    icon: ShieldCheck,
    allowedRoles: ['admin'],
    matchPaths: ['/audit'],
    navItems: [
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
    label: 'Admin Console',
    description: 'Users, Connectors, LLM and system configuration',
    icon: Settings2,
    // App.tsx lets only admins open the other pages
    allowedRoles: ['admin', 'qa_lead'],
    matchPaths: ['/admin'],
    navItems: [
      { path: '/admin/jira', label: 'Connector Settings', icon: Link2 },
      { path: '/admin/llm', label: 'LLM Orchestration', icon: Brain, allowedRoles: ['admin'] },
      { path: '/admin/users', label: 'User Management', icon: Users, allowedRoles: ['admin'] },
      { path: '/admin/budget', label: 'Budget', icon: Wallet, allowedRoles: ['admin'] },
      { path: '/admin/flags', label: 'Feature Flags', icon: Flag, allowedRoles: ['admin'] },
      { path: '/admin/branding', label: 'Branding', icon: Paintbrush, allowedRoles: ['admin'] },
    ],
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    description: 'LLM traces and observability via Langfuse',
    icon: Activity,
    allowedRoles: ['admin'],
    matchPaths: ['/monitoring'],
    navItems: [
      { path: '/monitoring', label: 'Langfuse Dashboard', icon: Activity },
    ],
  },
];
