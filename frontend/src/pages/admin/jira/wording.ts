import { formatDistanceToNow } from 'date-fns';
import type {
  ConditionOperator,
  FieldAssignment,
  JiraField,
  JiraProject,
  SkipCondition,
  SystemColumn,
} from '@/types/jira.types';

export const INTERVALS = [
  { minutes: 5, label: 'Every 5 minutes' },
  { minutes: 15, label: 'Every 15 minutes' },
  { minutes: 30, label: 'Every 30 minutes' },
  { minutes: 60, label: 'Every hour' },
  { minutes: 0, label: 'Only when someone asks' },
];

export const ago = (time: string) => formatDistanceToNow(new Date(time), { addSuffix: true });

export const ticketCount = (count: number) => `${count} ${count === 1 ? 'ticket' : 'tickets'}`;

export const projectName = (name: string, key: string) => (name === key ? key : `${name} (${key})`);

export function describeProject({ ticketCount: count, lastSyncedAt, syncMode }: JiraProject) {
  return [
    ticketCount(count),
    lastSyncedAt ? `checked ${ago(lastSyncedAt)}` : 'not checked yet',
    syncMode === 'auto' ? 'processed automatically' : 'waits for someone to click Process',
  ].join(', ');
}

// ─── Rules to skip tickets ───────────────────────────────────

export const SKIP_FIELDS: Record<string, string> = {
  acceptanceCriteria: 'acceptance criteria',
  description: 'description',
  labels: 'labels',
  storyPoints: 'story points',
  priority: 'priority',
  summary: 'title',
};

const PLURAL = ['acceptanceCriteria', 'labels', 'storyPoints'];

export function operatorLabels(field: string): Partial<Record<ConditionOperator, string>> {
  const isPlural = PLURAL.includes(field);
  const [be, contain, doNot] = isPlural ? ['are', 'contain', 'are not'] : ['is', 'contains', 'is not'];
  return {
    isEmpty: `${be} empty`,
    isNotEmpty: `${be} filled in`,
    ...(field === 'labels'
      ? { hasLabel: 'include' }
      : { contains: contain, equals: `${be} exactly`, notEquals: `${doNot} exactly` }),
  };
}

export const needsText = (operator: ConditionOperator) => !operator.endsWith('Empty');

/** One rule, read after "Skip a ticket if any of these is true". */
export function describeCondition({ field, operator, value }: SkipCondition) {
  // An older rule can combine a field and a test that the form no longer offers
  const test = operatorLabels(field)[operator] ?? operatorLabels('description')[operator];
  const text = needsText(operator) ? ` “${value}”` : '';
  const name = SKIP_FIELDS[field] ?? field;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${test}${text}`;
}

// ─── Fields for AI ───────────────────────────────────────────

/** What AI reads when a project has no field settings. The API has the same list. */
const USUAL_FIELDS: FieldAssignment[] = ['description', 'comments', 'priority', 'labels'].map(
  (id) => ({ id, role: 'primary' }),
);

export const COLUMNS: { value: SystemColumn; label: string }[] = [
  { value: 'module', label: 'Module' },
  { value: 'storyPoints', label: 'Story points' },
  { value: 'sprint', label: 'Sprint' },
  { value: 'description', label: 'Description' },
  { value: 'summary', label: 'Title' },
];

export const criteriaField = (fields: FieldAssignment[]) =>
  fields.find(({ mapTo }) => mapTo === 'acceptanceCriteria')?.id;

/** An empty list means the usual fields, so they must be written out before one is added. */
export const writtenOut = (fields: FieldAssignment[]) => (fields.length ? fields : USUAL_FIELDS);

const isUsual = (fields: FieldAssignment[]) =>
  fields.length === USUAL_FIELDS.length &&
  fields.every(
    ({ id, role, mapTo }) =>
      role === 'primary' && !mapTo && USUAL_FIELDS.some((usual) => usual.id === id),
  );

/** Moves the acceptance criteria to another Jira field, or to none. */
export function withCriteriaField(
  fields: FieldAssignment[],
  fieldId: string | null,
): FieldAssignment[] {
  const isStandard = (id: string) => id === 'summary' || USUAL_FIELDS.some((usual) => usual.id === id);
  const others = writtenOut(fields)
    .filter(({ id, mapTo }) => id !== fieldId && (mapTo !== 'acceptanceCriteria' || isStandard(id)))
    .map((field) =>
      field.mapTo === 'acceptanceCriteria' ? { id: field.id, role: field.role } : field,
    );
  if (fieldId) return [...others, { id: fieldId, role: 'primary', mapTo: 'acceptanceCriteria' }];
  // Back to "the usual fields", which also sends criteria that people type in ReqForce
  return isUsual(others) ? [] : others;
}

export const fieldName = (id: string, fields: JiraField[]) =>
  fields.find((field) => field.id === id)?.name ??
  (id.startsWith('customfield_') ? id : id.charAt(0).toUpperCase() + id.slice(1));

export function whoCanSee({ length }: unknown[]) {
  if (!length) return 'Only admins and lead BAs can see this project.';
  return `${length} ${length === 1 ? 'person' : 'people'} can see this project, besides admins and lead BAs.`;
}
