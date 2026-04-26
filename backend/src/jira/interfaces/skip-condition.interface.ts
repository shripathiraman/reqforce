export const CONDITION_OPERATORS = [
  'isEmpty',
  'isNotEmpty',
  'equals',
  'notEquals',
  'contains',
  'hasLabel',
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export interface SkipCondition {
  field: string;
  operator: ConditionOperator;
  value?: string;
}
