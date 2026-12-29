import type { SystemColumn } from '@/types/jira.types';

export const SYSTEM_COLUMNS: { value: SystemColumn; label: string }[] = [
  { value: 'acceptanceCriteria', label: 'Acceptance Criteria' },
  { value: 'module', label: 'Module' },
  { value: 'storyPoints', label: 'Story Points' },
  { value: 'sprint', label: 'Sprint' },
  { value: 'description', label: 'Description' },
  { value: 'summary', label: 'Summary' },
];

/** Resolve a field ID to a human-readable name using available metadata + system fallbacks. */
export function resolveFieldName(id: string, availableFields: { id: string; name: string }[]): string {
  const metaField = availableFields.find((f) => f.id === id);
  if (metaField) return metaField.name;
  const system = SYSTEM_COLUMNS.find((c) => c.value === id);
  if (system) return system.label;
  if (id === 'acceptanceCriteria') return 'Acceptance Criteria';
  if (id === 'storyPoints') return 'Story Points';
  return id;
}
