import { ScoringRule } from './entities/template.entity';

export interface ConfigurableRuleInput {
  title: string;
  businessValue: string;
  acceptanceCriteria: string[];
  constraints: string[];
}

export interface ConfigurableRuleResult {
  score: number;
  firedRules: Array<{ name: string; points: number }>;
  improvements: string[];
}

/**
 * Evaluates a set of configurable ScoringRules against a ticket's fields.
 * Used at scoring time (via ScoringCacheService) and in config-testing dry runs.
 */
export function runConfigurableRuleEngine(
  rules: ScoringRule[],
  input: ConfigurableRuleInput,
): ConfigurableRuleResult {
  let score = 0;
  const firedRules: Array<{ name: string; points: number }> = [];
  const improvements: string[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;

    const fieldValue = resolveField(input, rule.condition.field);
    const matches = evaluateCondition(fieldValue, rule.condition.operator, rule.condition.value);

    if (matches) {
      score += rule.points;
      firedRules.push({ name: rule.name, points: rule.points });
    } else {
      improvements.push(`Rule "${rule.name}" not satisfied — check ${rule.condition.field}`);
    }
  }

  return {
    score: Math.max(0, Math.min(9, score)),
    firedRules,
    improvements,
  };
}

function resolveField(input: ConfigurableRuleInput, field: string): string | number | string[] {
  switch (field) {
    case 'title':
      return input.title;
    case 'description':
    case 'businessValue':
      return input.businessValue;
    case 'acceptanceCriteria':
      return input.acceptanceCriteria;
    case 'constraints':
      return input.constraints;
    default:
      return '';
  }
}

function evaluateCondition(
  fieldValue: string | number | string[],
  operator: string,
  conditionValue: string,
): boolean {
  if (Array.isArray(fieldValue)) {
    const validItems = fieldValue.filter(x => x && x.trim().length > 0);
    switch (operator) {
      case 'equals':
        return validItems.length === Number(conditionValue);
      case 'greaterThan':
        return validItems.length > Number(conditionValue);
      case 'lessThan':
        return validItems.length < Number(conditionValue);
      case 'contains':
        return validItems.some(item => 
          item.toLowerCase().includes(conditionValue.toLowerCase())
        );
      default:
        return false;
    }
  }

  switch (operator) {
    case 'equals':
      return String(fieldValue).toLowerCase() === conditionValue.toLowerCase();
    case 'contains':
      return String(fieldValue).toLowerCase().includes(conditionValue.toLowerCase());
    case 'greaterThan':
      return Number(fieldValue) > Number(conditionValue);
    case 'lessThan':
      return Number(fieldValue) < Number(conditionValue);
    default:
      return false;
  }
}
