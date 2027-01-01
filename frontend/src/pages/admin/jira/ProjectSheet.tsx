import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { Fragment, useId, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { CheckList } from '@/components/shared/CheckList';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DiscardDialog } from '@/components/shared/DiscardDialog';
import type { Steps } from '@/components/shared/StepArrows';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { useProjectChoices, useProjectPeople } from '@/hooks/useJira';
import { useAddProject, useRemoveProject, useUpdateProject } from '@/hooks/useJiraMutations';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import type {
  AvailableProject,
  FieldAssignment,
  JiraProject,
  SkipCondition,
} from '@/types/jira.types';
import { cn } from '@/utils/cn';
import { getErrorMessage } from '@/utils/http';
import { AiPreview } from './AiPreview';
import { FieldSettings } from './FieldSettings';
import { ProjectPicker } from './ProjectPicker';
import { SkipRules } from './SkipRules';
import { ticketCount, whoCanSee } from './wording';

const schema = z.object({
  allowedIssueTypes: z.array(z.string()),
  triggerStatuses: z.array(z.string()),
  // A new project starts without an answer
  syncMode: z
    .enum(['auto', 'manual'])
    .nullish()
    .transform((mode, context) => {
      if (mode) return mode;
      context.addIssue({ code: 'custom', message: 'Choose one of the two.' });
      return z.NEVER;
    }),
  fieldsToExtract: z.array(z.custom<FieldAssignment>()),
  conditions: z.array(z.custom<SkipCondition>()),
});
type FormValues = z.input<typeof schema>;
type Settings = z.output<typeof schema>;

const MODES = [
  {
    value: 'auto',
    label: 'Process them automatically',
    hint: 'AI reads and scores each new ticket, and writes test cases for the good ones. This uses the AI budget.',
  },
  {
    value: 'manual',
    label: 'Wait until someone clicks Process',
    hint: 'New tickets only appear in the list.',
  },
] as const;

const NEW: FormValues = {
  allowedIssueTypes: [],
  triggerStatuses: [],
  syncMode: undefined,
  fieldsToExtract: [],
  conditions: [],
};

const valuesOf = (project: JiraProject): FormValues => ({
  allowedIssueTypes: project.allowedIssueTypes,
  triggerStatuses: project.triggerStatuses,
  syncMode: project.syncMode,
  fieldsToExtract: project.fieldsToExtract,
  conditions: project.conditions,
});

/** Saved names that Jira does not list stay visible, so that they can be removed. */
const options = (fromJira: string[] = [], saved: string[]) =>
  [...new Set([...fromJira, ...saved])].map((name) => ({ value: name, label: name }));

interface Props {
  /** Left out for a new project */
  project?: JiraProject;
  /** The preview shows ticket text, which the API gives to admins only */
  canPreview: boolean;
  /** The other projects in the list */
  steps?: Steps<JiraProject>;
  fallbackFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
}

export function ProjectSheet({ project, canPreview, steps, fallbackFocus, onClose }: Props) {
  const id = useId();
  const navigate = useNavigate();
  const returnFocus = useReturnFocus(fallbackFocus);
  const panel = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<AvailableProject | null>(null);
  const target = project ? { key: project.projectKey, name: project.projectName } : picked;

  const choices = useProjectChoices(target?.key ?? '');
  const people = useProjectPeople();
  const add = useAddProject();
  const update = useUpdateProject();
  const remove = useRemoveProject();
  const isSaving = add.isPending || update.isPending;

  const form = useForm<FormValues, unknown, Settings>({
    resolver: zodResolver(schema),
    defaultValues: project ? valuesOf(project) : NEW,
  });
  const values = useWatch({ control: form.control }) as FormValues;
  const modeError = form.formState.errors.syncMode;

  const members = (people.data ?? []).filter(({ projects }) => projects.includes(target?.key ?? ''));
  const accessPage = `/admin/users?access=${encodeURIComponent(target?.key ?? '')}`;

  const [isAddingRule, setIsAddingRule] = useState(false);
  /** How often Save was pressed while a rule was open */
  const [blocked, setBlocked] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [next, setNext] = useState<(() => void) | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const isDirty = form.formState.isDirty || isAddingRule || !!picked;

  const change = <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
    setProblem(null);
    form.setValue(field, value as never, { shouldDirty: true });
  };
  const leave = (action: () => void) => (isDirty ? setNext(() => action) : action());
  const step = async (direction: 1 | -1) => {
    const neighbour = await steps?.onStep(direction);
    if (!neighbour) return;
    form.reset(valuesOf(neighbour));
    changeAddingRule(false);
    setProblem(null);
  };
  const changeAddingRule = (isAdding: boolean) => {
    setIsAddingRule(isAdding);
    setBlocked(0);
  };

  const submit = form.handleSubmit(async (settings) => {
    if (!target) return;
    if (isAddingRule) return setBlocked((times) => times + 1);
    setProblem(null);
    try {
      if (project) {
        await update.mutateAsync({ key: target.key, payload: settings });
      } else {
        await add.mutateAsync({ projectKey: target.key, projectName: target.name, ...settings });
      }
      toast.success(project ? `${target.name} saved` : `${target.name} added`);
      onClose();
    } catch (error) {
      setProblem(getErrorMessage(error, 'The project could not be saved.'));
    }
  });

  const removeProject = async () => {
    if (!project) return;
    try {
      await remove.mutateAsync(project.projectKey);
      toast.success(`${project.projectName} removed`);
      onClose();
    } catch (error) {
      setIsRemoving(false);
      setProblem(getErrorMessage(error, 'The project could not be removed.'));
    }
  };

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && leave(onClose)}>
        <SheetContent
          hideCloseButton
          ref={panel}
          className="flex w-full flex-col gap-0 p-0 focus:outline-none sm:max-w-xl"
          onOpenAutoFocus={(event) => {
            returnFocus.onOpenAutoFocus();
            // The first question may still be loading, and the focus would skip it
            event.preventDefault();
            panel.current?.focus();
          }}
          onCloseAutoFocus={returnFocus.onCloseAutoFocus}
        >
          <DrawerHeader
            title={project ? project.projectName : `Add ${picked?.name ?? 'a project'}`}
            description={
              project
                ? `Tickets of ${project.projectKey} in Jira`
                : 'Choose a Jira project, then set it up.'
            }
            steps={
              project && steps
                ? {
                    noun: 'project',
                    name: project.projectName,
                    position: steps.position,
                    total: steps.total,
                    onStep: (direction) => leave(() => void step(direction)),
                  }
                : undefined
            }
          />

          <form
            id={`${id}-form`}
            onSubmit={submit}
            noValidate
            className="flex-1 overflow-y-auto px-6 py-5"
          >
            {!project && <ProjectPicker selected={picked} onSelect={setPicked} />}
            {target && (
              // The search boxes and open menus belong to one project
              <Fragment key={target.key}>
                <Section title="Which tickets?" help="Tick none in a list to take everything in it.">
                  {choices.isPending && (
                    <p role="status" className="text-sm text-muted-foreground">
                      Asking Jira for the choices…
                    </p>
                  )}
                  {choices.isError && (
                    <div>
                      <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                        The choices could not be loaded. {getErrorMessage(choices.error, '')}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() => choices.refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                  <CheckList
                    legend="Ticket types"
                    wrap
                    summary={countOf(values.allowedIssueTypes, 'All types')}
                    options={options(choices.data?.issueTypes, values.allowedIssueTypes)}
                    selected={values.allowedIssueTypes}
                    onChange={(types) => change('allowedIssueTypes', types)}
                  />
                  <CheckList
                    legend="Jira statuses"
                    wrap
                    summary={countOf(values.triggerStatuses, 'All statuses')}
                    options={options(choices.data?.statuses, values.triggerStatuses)}
                    selected={values.triggerStatuses}
                    onChange={(statuses) => change('triggerStatuses', statuses)}
                  />
                </Section>

                <Section title="What happens to them?">
                  <fieldset
                    className="space-y-2"
                    aria-describedby={modeError && `${id}-mode-error`}
                  >
                    <legend className="sr-only">What happens to new tickets</legend>
                    {MODES.map(({ value, label, hint }) => (
                      <label
                        key={value}
                        className={cn(
                          'flex cursor-pointer gap-3 rounded-lg border px-3 py-2 text-sm',
                          values.syncMode === value && 'border-primary bg-primary/5 ring-1 ring-primary',
                        )}
                      >
                        <input
                          type="radio"
                          value={value}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                          {...form.register('syncMode')}
                        />
                        <span>
                          <span className="font-medium">{label}</span>
                          <span className="block text-muted-foreground">{hint}</span>
                        </span>
                      </label>
                    ))}
                    {modeError && (
                      <p
                        id={`${id}-mode-error`}
                        role="alert"
                        className="text-sm text-red-700 dark:text-red-400"
                      >
                        {modeError.message}
                      </p>
                    )}
                  </fieldset>
                </Section>

                <Section title="Ticket fields">
                  <FieldSettings
                    fields={values.fieldsToExtract}
                    available={choices.data?.fields ?? []}
                    onChange={(fields) => change('fieldsToExtract', fields)}
                  />
                  {project && canPreview && (
                    <AiPreview
                      projectKey={project.projectKey}
                      fields={values.fieldsToExtract}
                      available={choices.data?.fields ?? []}
                    />
                  )}
                </Section>

                <Section
                  title="Skip some tickets"
                  help="A skipped ticket stays in the list, but AI does not read it."
                >
                  <SkipRules
                    conditions={values.conditions}
                    isAdding={isAddingRule}
                    blocked={blocked}
                    onAddingChange={changeAddingRule}
                    onChange={(conditions) => change('conditions', conditions)}
                  />
                </Section>

                <p className="pt-3.5 text-sm text-muted-foreground">
                  {project ? (
                    <>
                      {people.isSuccess && `${whoCanSee(members)} `}
                      <Link
                        to={accessPage}
                        className="font-medium text-primary underline underline-offset-4"
                        onClick={(event) => {
                          event.preventDefault();
                          leave(() => navigate(accessPage));
                        }}
                      >
                        Change who can see it
                      </Link>
                    </>
                  ) : (
                    'At first, only admins and lead BAs see a new project. After you add it, give others access in User Management.'
                  )}
                </p>
              </Fragment>
            )}
          </form>

          <footer className="space-y-3 border-t px-6 py-4">
            {problem && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {project && (
                <Button
                  variant="ghost"
                  className="mr-auto text-red-700 dark:text-red-400"
                  onClick={() => setIsRemoving(true)}
                >
                  Remove project
                </Button>
              )}
              <Button variant="outline" onClick={() => leave(onClose)}>
                Cancel
              </Button>
              <Button type="submit" form={`${id}-form`} disabled={!target || isSaving}>
                {isSaving ? 'Saving…' : project ? 'Save' : 'Add project'}
              </Button>
            </div>
          </footer>
        </SheetContent>
      </Sheet>

      <DiscardDialog next={next} onAnswered={() => setNext(null)} />
      {project && (
        <ConfirmDialog
          open={isRemoving}
          onOpenChange={setIsRemoving}
          title={`Remove ${project.projectName}?`}
          description={[
            'The settings on this panel are deleted, also who can see the project.',
            project.ticketCount > 0 &&
              `Its ${ticketCount(project.ticketCount)} and the test cases are kept, but the tickets are hidden. They come back when you add the project again and check Jira.`,
            'Nothing changes in Jira.',
          ]
            .filter(Boolean)
            .join(' ')}
          confirmLabel="Remove project"
          variant="destructive"
          loading={remove.isPending}
          onConfirm={removeProject}
        />
      )}
    </>
  );
}

const countOf = (selected: string[], all: string) =>
  selected.length ? `${selected.length} selected` : all;

/** One of the four parts of the panel, with a line below it. */
function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b py-3.5 first:pt-0">
      <div>
        <h3 className="text-[0.9375rem] font-semibold">{title}</h3>
        {help && <p className="mt-1 text-sm text-muted-foreground">{help}</p>}
      </div>
      {children}
    </section>
  );
}
