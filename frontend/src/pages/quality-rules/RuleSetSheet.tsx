import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { useId, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { DiscardDialog } from '@/components/shared/DiscardDialog';
import type { Steps } from '@/components/shared/StepArrows';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useCreateRuleSet, useSaveRuleSet, useSaveStandard } from '@/hooks/useQualityRules';
import type { Check, QualityRules, RuleSet } from '@/types/quality-rules.types';
import { getErrorMessage } from '@/utils/http';
import { CheckForm } from './CheckForm';
import { CheckRow } from './CheckRow';
import { EffectPreview } from './EffectPreview';
import { countOf } from './wording';

interface FormValues {
  name: string;
  checks: Check[];
  projectIds: string[];
  instructions: string;
}

export type RuleSetTarget = FormValues &
  ({ kind: 'standard' | 'ruleSet'; ruleSet: RuleSet } | { kind: 'new'; copyOf?: string });

interface Props {
  target: RuleSetTarget;
  rules: QualityRules;
  canEdit: boolean;
  /** The other rule sets */
  steps?: Steps<RuleSetTarget>;
  onClose: () => void;
}

const valuesOf = ({ name, checks, projectIds, instructions }: RuleSetTarget): FormValues => ({
  name,
  checks,
  projectIds,
  instructions,
});

const NEW_CHECK = 'new';
const SEARCH_FROM = 8;
const MAX_INSTRUCTIONS = 20_000;

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Use 120 characters or fewer.'),
  checks: z.array(z.custom<Check>()),
  projectIds: z.array(z.string()),
  instructions: z.string(),
});

export function RuleSetSheet({ target, rules, canEdit, steps, onClose }: Props) {
  const id = useId();
  const returnFocus = useReturnFocus();
  const panel = useRef<HTMLDivElement>(null);
  const isStandard = target.kind === 'standard';
  const saveStandard = useSaveStandard();
  const create = useCreateRuleSet();
  const save = useSaveRuleSet();
  const isSaving = saveStandard.isPending || create.isPending || save.isPending;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(target),
  });
  const { errors, isDirty } = form.formState;
  const { checks, projectIds } = useWatch({ control: form.control }) as FormValues;

  // The ID of the check whose form is open
  const [openCheck, setOpenCheck] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [next, setNext] = useState<(() => void) | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  const change = <K extends 'checks' | 'projectIds'>(field: K, value: FormValues[K]) => {
    setProblem(null);
    form.setValue(field, value as never, { shouldDirty: true });
  };
  const closeCheck = () => {
    setOpenCheck(null);
    // The button that had the focus is gone
    requestAnimationFrame(() => addButton.current?.focus());
  };
  const putCheck = (check: Check) => {
    change(
      'checks',
      checks.some((c) => c.id === check.id)
        ? checks.map((c) => (c.id === check.id ? check : c))
        : [...checks, check],
    );
    closeCheck();
  };

  const leave = (action: () => void) =>
    isDirty || openCheck ? setNext(() => action) : action();
  const close = () => leave(onClose);
  const step = async (direction: 1 | -1) => {
    const neighbour = await steps?.onStep(direction);
    if (!neighbour) return;
    form.reset(valuesOf(neighbour));
    setOpenCheck(null);
    setProblem(null);
  };

  const submit = form.handleSubmit(async (values) => {
    if (openCheck) return setProblem('Finish or cancel the check that is open first.');
    if (isStandard && !checks.length) return setProblem('Keep at least one check.');
    setProblem(null);
    try {
      if (target.kind === 'new') {
        await create.mutateAsync({ ...values, copyOf: target.copyOf });
      } else if (isStandard) {
        await saveStandard.mutateAsync({ checks: values.checks, version: target.ruleSet.version });
      } else {
        const { id: ruleSetId, version } = target.ruleSet;
        await save.mutateAsync({ id: ruleSetId, ...values, version });
      }
      toast.success(isStandard ? 'Company standard saved' : 'Rule set saved');
      onClose();
    } catch (error) {
      setProblem(getErrorMessage(error, 'The changes could not be saved.'));
    }
  });

  const affected = (isStandard ? rules.projects : projectIds).length;
  const leaving = target.projectIds.filter((projectId) => !projectIds.includes(projectId)).length;
  const openId = target.kind === 'new' ? 'new' : target.ruleSet.id;
  const title =
    target.kind === 'new' ? 'New rule set' : isStandard ? 'Company standard' : target.name;

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && close()}>
        <SheetContent
          hideCloseButton
          ref={panel}
          className="flex w-full flex-col gap-0 p-0 focus:outline-none sm:max-w-xl"
          onOpenAutoFocus={(event) => {
            returnFocus.onOpenAutoFocus();
            // The arrows come first, but reading starts at the name of the rule set
            if (!steps) return;
            event.preventDefault();
            panel.current?.focus();
          }}
          onCloseAutoFocus={returnFocus.onCloseAutoFocus}
        >
          <DrawerHeader
            title={title}
            description={
              isStandard
                ? 'Every project gets these checks.'
                : `These checks come on top of the ${countOf(rules.standard.checks.length, 'check')} of the company standard.`
            }
            steps={
              steps && {
                noun: 'rule set',
                name: target.name,
                position: steps.position,
                total: steps.total,
                onStep: (direction) => leave(() => void step(direction)),
              }
            }
          />

          <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
            {!isStandard && canEdit && (
              <form id={`${id}-form`} onSubmit={submit} noValidate>
                <Label htmlFor={`${id}-name`}>Name</Label>
                <Input
                  id={`${id}-name`}
                  className="mt-2"
                  placeholder="Such as Payments"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name && `${id}-name-error`}
                  {...form.register('name')}
                />
                {errors.name && (
                  <p id={`${id}-name-error`} role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
                    {errors.name.message}
                  </p>
                )}
              </form>
            )}

            {!isStandard && (
              <ProjectPicker
                // Its search belongs to one rule set
                key={openId}
                rules={rules}
                ownId={target.kind === 'new' ? null : target.ruleSet.id}
                selected={projectIds}
                canEdit={canEdit}
                onChange={(value) => change('projectIds', value)}
              />
            )}

            {!isStandard &&
              (canEdit ? (
                <div>
                  <Label htmlFor={`${id}-about`}>About these projects</Label>
                  <p id={`${id}-about-help`} className="mt-1 text-sm text-muted-foreground">
                    Optional. What the AI should know when it scores their tickets, such as the
                    business area and its rules.
                  </p>
                  <Textarea
                    id={`${id}-about`}
                    className="mt-2 min-h-32"
                    maxLength={MAX_INSTRUCTIONS}
                    aria-describedby={`${id}-about-help`}
                    {...form.register('instructions')}
                  />
                </div>
              ) : (
                <section aria-labelledby={`${id}-about`}>
                  <h3 id={`${id}-about`} className="text-sm font-semibold">
                    About these projects
                  </h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                    {target.instructions || 'Nothing added.'}
                  </p>
                </section>
              ))}

            <section aria-labelledby={`${id}-checks`}>
              <h3 id={`${id}-checks`} className="text-sm font-semibold">
                {isStandard ? 'Checks' : 'Extra checks'}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Every check counts for the score. A ticket that misses a must-have always goes to a
                person.
              </p>
              <ul className="mt-3 divide-y border-y empty:hidden">
                {checks.map((check) => (
                  <li key={check.id} className="py-3">
                    {openCheck === check.id ? (
                      <CheckForm check={check} onSubmit={putCheck} onCancel={closeCheck} />
                    ) : (
                      <CheckRow
                        check={check}
                        canEdit={canEdit}
                        onChange={(changed) =>
                          change('checks', checks.map((c) => (c.id === check.id ? changed : c)))
                        }
                        onOpen={() => setOpenCheck(check.id)}
                        onRemove={() => {
                          change('checks', checks.filter((c) => c.id !== check.id));
                          closeCheck();
                        }}
                      />
                    )}
                  </li>
                ))}
              </ul>
              {!checks.length && !openCheck && (
                <p className="mt-3 text-sm text-muted-foreground">No checks yet.</p>
              )}
              {openCheck === NEW_CHECK && (
                <div className="mt-4">
                  <CheckForm onSubmit={putCheck} onCancel={closeCheck} />
                </div>
              )}
              {canEdit && openCheck !== NEW_CHECK && (
                <Button
                  ref={addButton}
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => setOpenCheck(NEW_CHECK)}
                >
                  <Plus className="mr-2 h-4 w-4" aria-hidden />
                  Add a check
                </Button>
              )}
            </section>

            {canEdit && (
              <EffectPreview
                key={JSON.stringify([openId, checks, projectIds])}
                payload={isStandard ? { standard: true, checks } : { checks, projectIds }}
                hasProjects={affected > 0}
              />
            )}
          </div>

          {canEdit && (
            <footer className="space-y-3 border-t px-6 py-4">
              {problem && (
                <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                  {problem}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  <span>
                    {affected ? `This applies to ${countOf(affected, 'project')}.` : 'No project uses this yet.'}
                  </span>{' '}
                  {leaving > 0 && (
                    <span>
                      {countOf(leaving, 'project')} {leaving === 1 ? 'goes' : 'go'} back to the
                      company standard.
                    </span>
                  )}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={close}>
                    Cancel
                  </Button>
                  <Button onClick={submit} disabled={isSaving}>
                    {isSaving ? 'Saving…' : 'Save'}
                  </Button>
                </div>
              </div>
            </footer>
          )}
        </SheetContent>
      </Sheet>

      <DiscardDialog next={next} onAnswered={() => setNext(null)} />
    </>
  );
}

function ProjectPicker({
  rules,
  ownId,
  selected,
  canEdit,
  onChange,
}: {
  rules: QualityRules;
  ownId: string | null;
  selected: string[];
  canEdit: boolean;
  onChange: (projectIds: string[]) => void;
}) {
  const id = useId();
  const [search, setSearch] = useState('');
  const { projects, ruleSets } = rules;

  if (!canEdit) {
    const names = projects.filter((p) => selected.includes(p.id)).map((p) => `${p.name} (${p.key})`);
    return (
      <section aria-labelledby={`${id}-title`}>
        <h3 id={`${id}-title`} className="text-sm font-semibold">
          Projects
        </h3>
        <p className="mt-1 text-sm">{names.join(', ') || 'None of your projects use it.'}</p>
      </section>
    );
  }

  const wanted = search.trim().toLowerCase();
  const shown = projects.filter((p) => `${p.name} ${p.key}`.toLowerCase().includes(wanted));
  const otherRules = (ruleSetId: string | null) =>
    ruleSetId !== ownId && ruleSets.find((ruleSet) => ruleSet.id === ruleSetId)?.name;

  return (
    <fieldset>
      <legend className="text-sm font-semibold">Projects that use it</legend>
      {projects.length > SEARCH_FROM && (
        <Input
          className="mt-2"
          type="search"
          aria-label="Find a project"
          placeholder="Find a project"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      {!projects.length && (
        <p className="mt-1 text-sm text-muted-foreground">
          There are no projects yet. An admin adds them in Connector Settings.
        </p>
      )}
      <div className="mt-2 max-h-56 overflow-y-auto">
        {shown.map((project) => {
          const other = otherRules(project.ruleSetId);
          return (
            <div key={project.id} className="flex items-center gap-3 px-1">
              <Checkbox
                id={`${id}-${project.id}`}
                checked={selected.includes(project.id)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked === true
                      ? [...selected, project.id]
                      : selected.filter((projectId) => projectId !== project.id),
                  )
                }
              />
              <label htmlFor={`${id}-${project.id}`} className="flex-1 cursor-pointer py-2 text-sm">
                {project.name} ({project.key})
                {other && <span className="text-muted-foreground">, now uses {other}</span>}
              </label>
            </div>
          );
        })}
        {projects.length > 0 && !shown.length && (
          <p className="text-sm text-muted-foreground">No project matches.</p>
        )}
      </div>
    </fieldset>
  );
}
