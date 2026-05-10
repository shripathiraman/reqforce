export const CONDITION_OPERATORS = [
  'isEmpty',
  'isNotEmpty',
  'equals',
  'notEquals',
  'contains',
  'hasLabel',
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export const CONDITIONABLE_FIELDS = [
  'acceptanceCriteria',
  'description',
  'labels',
  'storyPoints',
  'priority',
  'summary',
] as const;

export type ConditionableField = (typeof CONDITIONABLE_FIELDS)[number];

export interface SkipCondition {
  id?: string;
  field: string;
  operator: ConditionOperator;
  value?: string;
}
