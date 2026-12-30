import { Badge } from '../ui/badge';
import { cn } from '@/utils/cn';
import type { TestCaseType } from '@/types/test-case.types';

const typeConfig: Record<TestCaseType, { label: string; class: string }> = {
  positive: { label: 'Positive', class: 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20' },
  negative: { label: 'Negative', class: 'bg-red-500/10 text-red-600 hover:bg-red-500/20' },
  boundary: { label: 'Boundary', class: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 hover:bg-amber-500/20' },
  edge_case: { label: 'Edge Case', class: 'bg-purple-500/10 text-purple-600 hover:bg-purple-500/20' },
};

interface TypeBadgeProps {
  type: TestCaseType;
  className?: string;
}

export function TypeBadge({ type, className }: TypeBadgeProps) {
  const config = typeConfig[type] ?? { label: type, class: 'bg-muted text-muted-foreground' };
  return (
    <Badge variant="secondary" className={cn('font-medium shadow-none', config.class, className)}>
      {config.label}
    </Badge>
  );
}
