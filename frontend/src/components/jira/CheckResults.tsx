import { useId } from 'react';
import { Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { CheckResult } from '@/types/jira.types';

/** What the ticket misses comes first, because that is what someone can fix. */
export function CheckResults({ checks }: { checks: CheckResult[] }) {
  const id = useId();
  const met = checks.filter((check) => check.met);
  const missed = checks.filter((check) => !check.met);

  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-2 text-sm font-semibold">
        {met.length} of {checks.length} checks met
      </h3>
      <ul className="divide-y rounded-lg border">
        {[...missed, ...met].map((check, index) => (
          <li key={index} className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
            {check.met ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
            ) : (
              <X className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" aria-hidden />
            )}
            <span className="flex-1">
              <span className="sr-only">{check.met ? 'Met: ' : 'Not met: '}</span>
              {check.name}
              {check.needs && (
                <span className="block text-xs text-muted-foreground">Needs {check.needs}</span>
              )}
            </span>
            {check.mustHave && <Badge variant="outline">Must have</Badge>}
          </li>
        ))}
      </ul>
    </section>
  );
}
