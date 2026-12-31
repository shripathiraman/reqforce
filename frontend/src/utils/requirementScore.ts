import type { RequirementScoreLabel } from '@/types/jira.types';

export function getRequirementScoreLabel(
  score: number | null | undefined,
  pct: number | null | undefined,
): RequirementScoreLabel {
  if (score === null || score === undefined) return 'Unscored';
  const p = pct ?? 0;
  if (p >= 80) return 'Good';
  if (p >= 60) return 'Needs Improvement';
  return 'Poor';
}
