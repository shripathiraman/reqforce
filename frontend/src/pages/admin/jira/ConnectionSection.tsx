import { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useJiraConnection } from '@/hooks/useJira';
import { useSyncJiraTickets } from '@/hooks/useJiraMutations';
import type { JiraConnection } from '@/types/jira.types';
import { ConnectionSheet } from './ConnectionSheet';
import { INTERVALS, ago } from './wording';

function describeChecks({ intervalMinutes, lastRunAt }: JiraConnection) {
  if (!intervalMinutes) return 'Checked only when someone asks';
  const interval = INTERVALS.find(({ minutes }) => minutes === intervalMinutes)?.label.toLowerCase();
  return `Checked ${interval}, ${lastRunAt ? `last time ${ago(lastRunAt)}` : 'not done yet'}`;
}

/** Where Jira is, whether it answers, and how often it is checked. */
export function ConnectionSection({ isAdmin }: { isAdmin: boolean }) {
  const { data: connection, isError } = useJiraConnection();
  const sync = useSyncJiraTickets();
  const [isEditing, setIsEditing] = useState(false);

  return (
    <section aria-labelledby="jira-connection" className="rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="jira-connection" className="text-lg font-semibold">
            Jira connection
          </h2>
          {isError && (
            <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
              The connection could not be loaded.
            </p>
          )}
          {connection?.isConfigured && (
            <>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
                <span className="break-all">{connection.address}</span>
                <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  <span>Connected</span>
                </span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{describeChecks(connection)}</p>
            </>
          )}
          {connection && !connection.isConfigured && (
            <p className="mt-1 text-sm">
              Not connected, so no tickets arrive.{' '}
              {isAdmin ? 'Choose Edit to connect it.' : 'Ask an admin to connect Jira.'}
            </p>
          )}
        </div>
        {connection && (
          <div className="flex gap-2">
            {connection.isConfigured && (
              <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending}>
                {sync.isPending ? 'Checking…' : 'Check Jira now'}
              </Button>
            )}
            {isAdmin && (
              <Button
                variant="outline"
                aria-label="Edit Jira connection"
                onClick={() => setIsEditing(true)}
              >
                Edit
              </Button>
            )}
          </div>
        )}
      </div>
      {!!connection?.errors.length && (
        <div className="mt-4 text-sm">
          <h3 className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 text-red-700 dark:text-red-400" aria-hidden />
            The last check had problems
          </h3>
          <ul className="mt-1 space-y-1">
            {connection.errors.map(({ projectKey, error }) => (
              <li key={projectKey}>{`${projectKey}: ${error}`}</li>
            ))}
          </ul>
        </div>
      )}
      {isEditing && connection && (
        <ConnectionSheet connection={connection} onClose={() => setIsEditing(false)} />
      )}
    </section>
  );
}
