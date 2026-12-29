import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageContainer } from '@/components/shared/PageContainer';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useCoverage } from '@/hooks/useCoverage';
import type { Coverage, ModuleCoverage } from '@/types/coverage.types';
import { cn } from '@/utils/cn';
import { CoverageTable } from './components/CoverageTable';

type CountField = 'totalTickets' | 'coveredCount' | 'partialCount' | 'missingCount';

const TOTALS: { label: string; field: CountField }[] = [
  { label: 'Requirements', field: 'totalTickets' },
  { label: 'Covered', field: 'coveredCount' },
  { label: 'Partial', field: 'partialCount' },
  { label: 'No tests', field: 'missingCount' },
];

function CoverageReport({ modules, tickets }: Coverage) {
  const [activeModule, setActiveModule] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const text = search.trim().toLowerCase();
  const shown = tickets.filter(
    (ticket) =>
      (activeModule === null || (ticket.module || 'Unassigned') === activeModule) &&
      `${ticket.ticketId} ${ticket.title}`.toLowerCase().includes(text),
  );
  const total = (field: CountField) =>
    modules.reduce((sum, module: ModuleCoverage) => sum + module[field], 0);

  return (
    <div className="space-y-8">
      <ul aria-label="Totals" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {TOTALS.map(({ label, field }) => (
          <li key={field} className="rounded-xl border bg-card p-4">
            <span className="block text-sm text-muted-foreground">{label}</span>
            <span className="text-3xl font-semibold tabular-nums">{total(field)}</span>
          </li>
        ))}
      </ul>

      <section aria-labelledby="coverage-modules">
        <h2 id="coverage-modules" className="text-lg font-semibold">
          Modules
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Select a module to show only its requirements.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {modules.map((module) => {
            const active = module.name === activeModule;
            return (
              <button
                key={module.name}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveModule(active ? null : module.name)}
                className={cn(
                  'rounded-xl border bg-card p-4 text-left hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  active && 'border-primary ring-1 ring-primary',
                )}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{module.name}</span>
                  <span className="font-semibold tabular-nums">{module.score}%</span>
                </span>
                <span aria-hidden="true" className="mt-3 block h-1.5 overflow-hidden rounded bg-muted">
                  <span className="block h-full bg-primary" style={{ width: `${module.score}%` }} />
                </span>
                <span className="mt-2 block text-sm text-muted-foreground">
                  {module.coveredCount} of {module.totalTickets} covered
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="coverage-requirements">
        <h2 id="coverage-requirements" className="text-lg font-semibold">
          Requirements
        </h2>
        <div className="my-4 flex flex-wrap items-end justify-between gap-4">
          <div className="w-full max-w-sm space-y-2">
            <Label htmlFor="coverage-search">Search requirements</Label>
            <Input
              id="coverage-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {shown.length} of {tickets.length} requirements shown
          </p>
        </div>
        {shown.length > 0 && <CoverageTable tickets={shown} />}
      </section>
    </div>
  );
}

export function CoverageIntelligencePage() {
  const { data, isPending, isError, refetch } = useCoverage();

  return (
    <PageContainer
      title="Coverage Intelligence"
      description="Test cases compared with the acceptance criteria of each requirement. A requirement without criteria needs five test cases, and 80% counts as covered."
    >
      {isPending && (
        <div role="status">
          <span className="sr-only">Loading coverage</span>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="mt-8 h-64 w-full" />
        </div>
      )}
      {isError && (
        <Alert>
          <AlertTitle>Coverage could not be loaded</AlertTitle>
          <AlertDescription>
            <p>The server did not return any coverage. Check that it is running, then try again.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {data && data.tickets.length === 0 && (
        <EmptyState
          icon={ShieldCheck}
          title="No requirements to measure yet"
          description="Import requirements from Jira, and their test coverage appears here."
          action={
            <Link to="/jira-tickets" className={buttonVariants({ variant: 'outline' })}>
              Go to Requirements
            </Link>
          }
        />
      )}
      {data && data.tickets.length > 0 && <CoverageReport {...data} />}
    </PageContainer>
  );
}
