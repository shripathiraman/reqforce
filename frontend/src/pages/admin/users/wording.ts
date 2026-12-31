import { formatDistanceToNow } from 'date-fns';
import { ROLE_LABELS } from '@/config/constants';
import type { Person, UserRole } from '@/types/user.types';

export const ROLE_HINTS: Record<UserRole, string> = {
  admin: 'Everything, including the Jira account, AI settings, budget and audit log.',
  qa_lead: 'Sets up quality rules, projects and people, and decides on reviews.',
  qa_tester: 'Works on requirements and test cases.',
  viewer: 'Looks, but does not change anything.',
};

/** They see only the projects that they are given, and a lead BA manages them. */
export const MEMBER_ROLES: UserRole[] = ['qa_tester', 'viewer'];

const list = new Intl.ListFormat('en', { type: 'conjunction' });

export function describePerson({ role, projects, lastSignedInAt }: Person) {
  const sees = !MEMBER_ROLES.includes(role)
    ? 'sees every project'
    : projects.length
      ? `sees ${list.format(projects)}`
      : 'sees no project yet';
  const signedIn = lastSignedInAt
    ? `last signed in ${formatDistanceToNow(new Date(lastSignedInAt), { addSuffix: true })}`
    : 'has not signed in yet';
  return [ROLE_LABELS[role], sees, signedIn].join(', ');
}

export const nameWithKey = (name: string, key: string) => (name === key ? key : `${name} (${key})`);
