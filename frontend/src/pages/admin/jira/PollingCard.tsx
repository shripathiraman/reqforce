import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { formatRelative } from 'date-fns';
import { Activity, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useJiraPolling } from '@/hooks/useJira';
import { useUpdateJiraPolling } from '@/hooks/useJiraMutations';

const INTERVALS = [
  { minutes: 5, label: 'Every 5 minutes' },
  { minutes: 15, label: 'Every 15 minutes' },
  { minutes: 30, label: 'Every 30 minutes' },
  { minutes: 60, label: 'Every hour' },
  { minutes: 0, label: 'Off' },
];

const HEADING = 'text-xs font-bold tracking-widest uppercase text-muted-foreground mb-2';

/** How often Jira is checked for new tickets, and how the last check went. */
export function PollingCard() {
  const { data: polling, isError } = useJiraPolling();
  const update = useUpdateJiraPolling();
  const [draft, setDraft] = useState<number | null>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const isEditing = draft !== null;

  // Keep keyboard focus on the control that replaced the one just used
  useEffect(() => {
    if (isEditing) selectRef.current?.focus();
    else if (wasEditing.current) editRef.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (draft !== null) update.mutate(draft, { onSuccess: () => setDraft(null) });
  };

  return (
    <section
      aria-labelledby="polling-title"
      className="rounded-2xl bg-card text-card-foreground shadow-xl border border-border p-6"
    >
      <div className="flex items-center gap-3 mb-6">
        <Activity aria-hidden className="w-5 h-5 text-blue-500 dark:text-blue-400" />
        <h2 id="polling-title" className="text-sm font-bold tracking-widest uppercase text-foreground">
          Global Sync Engine
        </h2>
      </div>

      {isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not load the polling settings.
        </p>
      )}

      {polling && (
        <div className="space-y-6">
          <div>
            <h3 className={HEADING}>Polling Frequency</h3>
            {isEditing ? (
              <form onSubmit={save} className="space-y-3">
                <select
                  ref={selectRef}
                  aria-label="Polling frequency"
                  value={draft}
                  onChange={(event) => setDraft(Number(event.target.value))}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  {INTERVALS.map(({ minutes, label }) => (
                    <option key={minutes} value={minutes}>
                      {label}
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={update.isPending}>
                    {update.isPending && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />}
                    Save
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between bg-muted/50 border border-border rounded-lg p-3">
                <span className="font-semibold text-sm text-foreground">
                  {INTERVALS.find(({ minutes }) => minutes === polling.intervalMinutes)?.label}
                </span>
                <Button
                  ref={editRef}
                  variant="outline"
                  size="sm"
                  aria-label="Edit polling frequency"
                  onClick={() => setDraft(polling.intervalMinutes)}
                >
                  Edit
                </Button>
              </div>
            )}
          </div>

          <div>
            <h3 className={HEADING}>Last Automatic Check</h3>
            <p className="text-sm font-medium text-foreground">
              {polling.lastRunAt ? formatRelative(new Date(polling.lastRunAt), new Date()) : 'Never'}
            </p>
            {polling.errors.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm text-foreground">
                {polling.errors.map(({ projectKey, error }) => (
                  <li key={projectKey} className="flex items-start gap-2">
                    <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{`${projectKey}: ${error}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
