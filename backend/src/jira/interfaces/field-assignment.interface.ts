export const FIELD_ROLES = ['primary', 'context', 'excluded'] as const;

export type FieldRole = (typeof FIELD_ROLES)[number];

export interface FieldAssignment {
  id: string;
  role: FieldRole;
  mapTo?: string;
}

/** Handles legacy string[] stored in DB before role assignment was introduced. */
export function normalizeFieldAssignments(
  raw: (FieldAssignment | string)[],
): FieldAssignment[] {
  return raw.map((item) =>
    typeof item === 'string' ? { id: item, role: 'primary' as FieldRole } : item,
  );
}
