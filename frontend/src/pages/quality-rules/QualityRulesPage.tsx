import { useRef, useState } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { PageContainer } from '@/components/shared/PageContainer';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAssignProject, useDeleteRuleSet, useQualityRules } from '@/hooks/useQualityRules';
import { useAuth } from '@/providers/AuthProvider';
import type { QualityRules, RuleProject, RuleSet } from '@/types/quality-rules.types';
import { getErrorMessage } from '@/utils/http';
import { RuleSetSheet } from './RuleSetSheet';
import type { RuleSetTarget } from './RuleSetSheet';
import { countOf } from './wording';

const TITLE = 'Quality Rules';
const DESCRIPTION = 'What a ticket needs before test cases are written.';
const SHOWN_PROJECTS = 3;

export function QualityRulesPage() {
  const { data, isError, refetch } = useQualityRules();

  if (data) return <Rules rules={data} />;
  return (
    <PageContainer title={TITLE} description={DESCRIPTION}>
      {isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-4">
          <p>The rules could not be loaded.</p>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <p role="status" className="text-muted-foreground">
          Loading the rules…
        </p>
      )}
    </PageContainer>
  );
}

function usedBy(projects: RuleProject[]): string {
  if (!projects.length) return 'No projects yet';
  const names = projects.slice(0, SHOWN_PROJECTS).map((project) => project.name);
  const more = projects.length - names.length;
  return `Used by ${names.join(', ')}${more ? ` and ${more} more` : ''}`;
}

function Rules({ rules }: { rules: QualityRules }) {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'qa_lead';
  const [target, setTarget] = useState<RuleSetTarget | null>(null);
  const [toDelete, setToDelete] = useState<RuleSet | null>(null);
  const remove = useDeleteRuleSet();
  const ruleSetsHeading = useRef<HTMLHeadingElement>(null);
  const { standard, ruleSets, projects } = rules;

  const projectsOf = (ruleSet: RuleSet) => projects.filter((p) => p.ruleSetId === ruleSet.id);
  const edit = (ruleSet: RuleSet) =>
    setTarget({
      kind: 'ruleSet',
      ruleSet,
      name: ruleSet.name,
      checks: ruleSet.checks,
      projectIds: projectsOf(ruleSet).map((project) => project.id),
    });
  const returning = toDelete ? projectsOf(toDelete).length : 0;

  return (
    <PageContainer
      title={TITLE}
      description={DESCRIPTION}
      actions={
        canEdit && (
          <Button onClick={() => setTarget({ kind: 'new', name: '', checks: [], projectIds: [] })}>
            <Plus className="mr-2 h-4 w-4" aria-hidden />
            New rule set
          </Button>
        )
      }
    >
      <div className="space-y-8">
        {projects
          .filter((project) => project.hasOwnChecks)
          .map((project) => (
            <OwnChecksNotice
              key={project.id}
              project={project}
              follows={ruleSets.find((r) => r.id === project.ruleSetId)?.name ?? 'the company standard'}
              canEdit={canEdit}
            />
          ))}

        <section aria-labelledby="standard" className="rounded-xl border bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="standard" className="text-lg font-semibold">
                Company standard
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Every project gets {standard.checks.length === 1 ? 'this' : 'these'}{' '}
                {countOf(standard.checks.length, 'check')}.
              </p>
            </div>
            <Button
              variant="outline"
              aria-label={canEdit ? 'Edit company standard' : 'View company standard'}
              onClick={() =>
                setTarget({
                  kind: 'standard',
                  ruleSet: standard,
                  name: 'Company standard',
                  checks: standard.checks,
                  projectIds: [],
                })
              }
            >
              {canEdit ? 'Edit' : 'View'}
            </Button>
          </div>
          <ul className="mt-5 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {standard.checks.map((check) => (
              <li key={check.id} className="flex items-start justify-between gap-3 border-t pt-3 text-sm">
                <span className={check.enabled ? undefined : 'text-muted-foreground'}>{check.name}</span>
                {!check.enabled && <Badge variant="outline">Off</Badge>}
                {check.mustHave && <Badge className="shrink-0">Must have</Badge>}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="rule-sets">
          <h2
            id="rule-sets"
            ref={ruleSetsHeading}
            tabIndex={-1}
            className="text-lg font-semibold focus:outline-none"
          >
            Rule sets
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The company standard plus extra checks, for the projects that need them.
          </p>
          {ruleSets.length ? (
            <ul className="mt-4 divide-y rounded-xl border bg-card">
              {ruleSets.map((ruleSet) => (
                <li
                  key={ruleSet.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-4"
                >
                  <div className="min-w-0 flex-1 basis-60">
                    <h3 className="font-medium">{ruleSet.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {countOf(ruleSet.checks.length, 'extra check')}. {usedBy(projectsOf(ruleSet))}.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {canEdit ? (
                      <>
                        <RowButton icon={Pencil} label="Edit" of={ruleSet} onClick={() => edit(ruleSet)} />
                        <RowButton
                          icon={Copy}
                          label="Duplicate"
                          of={ruleSet}
                          onClick={() =>
                            setTarget({
                              kind: 'new',
                              name: `Copy of ${ruleSet.name}`.slice(0, 120),
                              checks: ruleSet.checks,
                              projectIds: [],
                              copyOf: ruleSet.id,
                            })
                          }
                        />
                        <RowButton
                          icon={Trash2}
                          label="Delete"
                          of={ruleSet}
                          onClick={() => setToDelete(ruleSet)}
                        />
                      </>
                    ) : (
                      <RowButton label="View" of={ruleSet} onClick={() => edit(ruleSet)} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
              All projects follow the company standard. Add a rule set when some of them need more.
            </p>
          )}
        </section>
      </div>

      {target && (
        <RuleSetSheet
          target={target}
          rules={rules}
          canEdit={canEdit}
          onClose={() => setTarget(null)}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={() => setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description={`${
          returning
            ? `${countOf(returning, 'project')} ${returning === 1 ? 'goes' : 'go'} back to the company standard. `
            : ''
        }Existing scores stay. This cannot be undone.`}
        confirmLabel="Delete rule set"
        variant="destructive"
        loading={remove.isPending}
        fallbackFocus={ruleSetsHeading}
        onConfirm={() =>
          toDelete &&
          remove.mutate(toDelete.id, {
            onSuccess: () => {
              toast.success('Rule set deleted');
              setToDelete(null);
            },
            onError: (error) =>
              toast.error(getErrorMessage(error, 'The rule set could not be deleted')),
          })
        }
      />
    </PageContainer>
  );
}

function RowButton({
  icon: Icon,
  label,
  of,
  onClick,
}: {
  icon?: typeof Pencil;
  label: string;
  of: RuleSet;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" size="sm" aria-label={`${label} ${of.name}`} onClick={onClick}>
      {Icon && <Icon className="mr-2 h-4 w-4" aria-hidden />}
      {label}
    </Button>
  );
}

function OwnChecksNotice({
  project,
  follows,
  canEdit,
}: {
  project: RuleProject;
  follows: string;
  canEdit: boolean;
}) {
  const assign = useAssignProject();
  return (
    <Alert role="note">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {project.name} ({project.key}) does not follow {follows}. Someone changed its checks in
          Connector Settings.
        </span>
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Follow the rules: ${project.name}`}
            disabled={assign.isPending}
            onClick={() =>
              assign.mutate(
                { projectId: project.id, ruleSetId: project.ruleSetId },
                {
                  onSuccess: () => toast.success(`${project.name} follows ${follows} again`),
                  onError: (error) =>
                    toast.error(getErrorMessage(error, 'The project could not be changed')),
                },
              )
            }
          >
            Follow the rules
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
