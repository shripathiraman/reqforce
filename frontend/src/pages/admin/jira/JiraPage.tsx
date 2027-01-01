import { useRef, useState } from 'react';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useJiraProjects } from '@/hooks/useJira';
import { useAuth } from '@/providers/AuthProvider';
import { ConnectionSection } from './ConnectionSection';
import { ProjectSheet } from './ProjectSheet';
import { describeProject, projectName } from './wording';

const SEARCH_FROM = 9;

export function JiraPage() {
  const { user } = useAuth();
  return (
    <PageContainer
      title="Connector Settings"
      description="Where the tickets come from, and what happens to them."
    >
      <ErrorBoundary>
        <div className="space-y-6">
          <ConnectionSection isAdmin={user?.role === 'admin'} />
          <ProjectsSection isAdmin={user?.role === 'admin'} />
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}

function ProjectsSection({ isAdmin }: { isAdmin: boolean }) {
  const { data: projects, isPending, isError, refetch } = useJiraProjects();
  const [search, setSearch] = useState('');
  // The key of the project whose panel is open
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  const open = projects?.find((project) => project.projectKey === openKey);
  const wanted = search.trim().toLowerCase();
  const shown = projects?.filter((project) =>
    projectName(project.projectName, project.projectKey).toLowerCase().includes(wanted),
  );

  const position = (shown ?? []).findIndex(({ projectKey }) => projectKey === openKey) + 1;
  const step = async (direction: 1 | -1) => {
    const neighbour = shown?.[position - 1 + direction];
    if (neighbour) setOpenKey(neighbour.projectKey);
    return neighbour;
  };

  return (
    <section aria-labelledby="jira-projects" className="rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="jira-projects" className="text-lg font-semibold">
          Projects
        </h2>
        <Button ref={addButton} onClick={() => setIsAdding(true)}>
          Add a project
        </Button>
      </div>
      {isPending && (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Loading…
        </p>
      )}
      {isError && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            The projects could not be loaded.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      )}
      {projects?.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          There are no projects yet. Add one to download its tickets.
        </p>
      )}
      {projects && projects.length >= SEARCH_FROM && (
        <Input
          type="search"
          className="mt-4 sm:max-w-xs"
          aria-label="Find a project"
          placeholder="Find a project"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <ul className="mt-4 divide-y empty:hidden">
        {shown?.map((project) => (
          <li key={project.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="break-words font-medium">
                {projectName(project.projectName, project.projectKey)}
              </p>
              <p className="text-sm text-muted-foreground">{describeProject(project)}</p>
            </div>
            <Button
              variant="outline"
              aria-label={`Set up ${project.projectName}`}
              onClick={() => setOpenKey(project.projectKey)}
            >
              Set up
            </Button>
          </li>
        ))}
      </ul>
      {projects && projects.length > 0 && !shown?.length && (
        <p className="mt-4 text-sm text-muted-foreground">No project has that name.</p>
      )}

      {open && (
        <ProjectSheet
          project={open}
          canPreview={isAdmin}
          steps={{ position, total: shown?.length ?? 0, onStep: step }}
          fallbackFocus={addButton}
          onClose={() => setOpenKey(null)}
        />
      )}
      {isAdding && (
        <ProjectSheet
          canPreview={isAdmin}
          fallbackFocus={addButton}
          onClose={() => setIsAdding(false)}
        />
      )}
    </section>
  );
}
