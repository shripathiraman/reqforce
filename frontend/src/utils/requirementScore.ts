import type { RequirementScoreLabel } from '@/types/jira.types';

// Thresholds match the backend getRequirementScoreLabel in jira-ticket.entity.ts
export function getRequirementScoreLabel(
  score: number | null | undefined,
  pct: number | null | undefined,
): RequirementScoreLabel {
  if (score === null || score === undefined) return 'Unscored';
  const p = pct ?? 0;
  if (p >= 80) return 'Auto-Generate Ready';
  if (p >= 60) return 'Needs Improvement';
  return 'Poor';
}
