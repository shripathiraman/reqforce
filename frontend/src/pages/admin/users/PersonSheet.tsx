import { useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { CheckList } from '@/components/shared/CheckList';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DiscardDialog } from '@/components/shared/DiscardDialog';
import { StepArrows } from '@/components/shared/StepArrows';
import type { Steps } from '@/components/shared/StepArrows';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { ROLE_LABELS, USER_ROLES } from '@/config/constants';
import { useJiraProjects } from '@/hooks/useJira';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useAddPerson, useChangePerson, useNewPassword, useRemovePerson } from '@/hooks/useUsers';
import type { Person } from '@/types/user.types';
import { getErrorMessage } from '@/utils/http';
import type { NewPassword } from './PasswordDialog';
import { MEMBER_ROLES, ROLE_HINTS, nameWithKey } from './wording';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(255, 'Use at most 255 characters.'),
  email: z.email('Enter an email address.'),
  role: z.enum(['admin', 'qa_lead', 'qa_tester', 'viewer']),
  projects: z.array(z.string()),
});
type FormValues = z.infer<typeof schema>;

const valuesOf = (person?: Person): FormValues => ({
  name: person?.name ?? '',
  email: person?.email ?? '',
  role: person?.role ?? 'qa_tester',
  projects: person?.projects ?? [],
});

type Question = 'password' | 'block' | 'remove';

interface Props {
  /** Left out for a new person */
  person?: Person;
  /** The other people in the list */
  steps?: Steps<Person>;
  isOwnAccount?: boolean;
  /** Only an admin may manage admins and lead BAs */
  isAdmin: boolean;
  fallbackFocus: RefObject<HTMLElement | null>;
  onPassword: (password: NewPassword) => void;
  onClose: () => void;
}

export function PersonSheet({
  person,
  steps,
  isOwnAccount = false,
  isAdmin,
  fallbackFocus,
  onPassword,
  onClose,
}: Props) {
  const id = useId();
  const returnFocus = useReturnFocus(fallbackFocus);
  const panel = useRef<HTMLDivElement>(null);
  const projects = useJiraProjects();
  const add = useAddPerson();
  const change = useChangePerson();
  const remove = useRemovePerson();
  const newPassword = useNewPassword();
  const [question, setQuestion] = useState<Question | null>(null);
  const [next, setNext] = useState<(() => void) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(person),
  });
  const { errors, isDirty } = form.formState;
  const role = useWatch({ control: form.control, name: 'role' });
  const chosen = useWatch({ control: form.control, name: 'projects' });
  const needsProjects = MEMBER_ROLES.includes(role);
  const isSaving = add.isPending || change.isPending;

  const leave = (action: () => void) => (isDirty ? setNext(() => action) : action());
  const step = async (direction: 1 | -1) => {
    const neighbour = await steps?.onStep(direction);
    if (!neighbour) return;
    form.reset(valuesOf(neighbour));
    setProblem(null);
  };

  /** Closes the panel when `action` worked, and otherwise says why not. */
  const run = async (action: () => Promise<unknown>, done?: string) => {
    setProblem(null);
    try {
      await action();
      if (done) toast.success(done);
      onClose();
    } catch (error) {
      setQuestion(null);
      setProblem(getErrorMessage(error, 'This did not work. Try again.'));
    }
  };

  const submit = form.handleSubmit((values) => {
    const access = needsProjects ? { projects: values.projects } : {};
    if (!person) {
      return run(async () => {
        const { name, email } = values;
        const { tempPassword } = await add.mutateAsync({ name, email, role: values.role, ...access });
        onPassword({ name, password: tempPassword });
      });
    }
    const changes = isOwnAccount
      ? { name: values.name }
      : { name: values.name, role: values.role, ...access };
    return run(() => change.mutateAsync({ id: person.id, changes }), `${values.name} saved`);
  });

  const setStatus = (status: 'active' | 'inactive', done: string) =>
    person && run(() => change.mutateAsync({ id: person.id, changes: { status } }), done);

  const makePassword = () =>
    person &&
    run(async () => {
      const { tempPassword } = await newPassword.mutateAsync(person.id);
      onPassword({ name: person.name, password: tempPassword });
    });

  const names = new Map(
    projects.data?.map(({ projectKey: key, projectName: name }) => [
      key,
      nameWithKey(name, key),
    ]),
  );
  // Also the ones that are given but not loaded
  const options = [...new Set([...names.keys(), ...chosen])].map((key) => ({
    value: key,
    label: names.get(key) ?? key,
  }));

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && leave(onClose)}>
        <SheetContent
          ref={panel}
          className="flex w-full flex-col gap-0 p-0 focus:outline-none sm:max-w-lg"
          onOpenAutoFocus={(event) => {
            returnFocus.onOpenAutoFocus();
            // The arrows come first, but reading starts at the name of the person
            if (!steps) return;
            event.preventDefault();
            panel.current?.focus();
          }}
          onCloseAutoFocus={returnFocus.onCloseAutoFocus}
        >
          <header className="border-b px-6 py-5 pr-12">
            {person && steps && (
              <StepArrows
                noun="person"
                name={person.name}
                position={steps.position}
                total={steps.total}
                onStep={(direction) => leave(() => void step(direction))}
              />
            )}
            <SheetTitle className="break-words">{person ? person.name : 'Add a person'}</SheetTitle>
            <SheetDescription className="mt-1 break-all">
              {person ? person.email : 'They get a temporary password that you pass on.'}
            </SheetDescription>
          </header>

          <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
            <form id={`${id}-form`} onSubmit={submit} noValidate className="space-y-8">
              <div>
                <Label htmlFor={`${id}-name`}>Name</Label>
                <Input
                  id={`${id}-name`}
                  autoComplete="off"
                  className="mt-2"
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name && `${id}-name-error`}
                  {...form.register('name')}
                />
                <FieldError id={`${id}-name-error`} message={errors.name?.message} />
              </div>
              {!person && (
                <div>
                  <Label htmlFor={`${id}-email`}>Email</Label>
                  <Input
                    id={`${id}-email`}
                    type="email"
                    autoComplete="off"
                    className="mt-2"
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email && `${id}-email-error`}
                    {...form.register('email')}
                  />
                  <FieldError id={`${id}-email-error`} message={errors.email?.message} />
                </div>
              )}

              {isOwnAccount ? (
                <p className="text-sm text-muted-foreground">
                  This is your own account. Another admin can change your role, and you can change
                  your password on your profile.
                </p>
              ) : (
                <>
                  <fieldset>
                    <legend className="text-sm font-medium">Role</legend>
                    {USER_ROLES.filter((value) => isAdmin || MEMBER_ROLES.includes(value)).map(
                      (value) => (
                        <label key={value} className="flex cursor-pointer gap-3 py-2 text-sm">
                          <input
                            type="radio"
                            value={value}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                            {...form.register('role')}
                          />
                          <span>
                            <span className="font-medium">{ROLE_LABELS[value]}</span>
                            <span className="block text-muted-foreground">{ROLE_HINTS[value]}</span>
                          </span>
                        </label>
                      ),
                    )}
                  </fieldset>

                  {needsProjects ? (
                    <div>
                      <CheckList
                        legend="Projects"
                        hint={
                          projects.data?.length === 0
                            ? 'There are none yet. Add them in Connector Settings.'
                            : 'They see the Jira tickets of these projects only.'
                        }
                        options={options}
                        selected={chosen}
                        onChange={(keys) => form.setValue('projects', keys, { shouldDirty: true })}
                      />
                      {projects.isError && (
                        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                          The projects could not be loaded.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">This role sees every project.</p>
                  )}
                </>
              )}
            </form>

            {person && !isOwnAccount && (
              <section aria-labelledby={`${id}-account`} className="border-t pt-6">
                <h3 id={`${id}-account`} className="text-sm font-medium">
                  Account
                </h3>
                {isDirty && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Save or cancel your changes first.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={isDirty}
                    onClick={() => setQuestion('password')}
                  >
                    New password
                  </Button>
                  {person.status === 'active' ? (
                    <Button
                      variant="outline"
                      disabled={isDirty}
                      onClick={() => setQuestion('block')}
                    >
                      Block
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      disabled={isDirty || change.isPending}
                      onClick={() => setStatus('active', `${person.name} can sign in again`)}
                    >
                      Unblock
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    className="text-red-700 dark:text-red-400"
                    disabled={isDirty}
                    onClick={() => setQuestion('remove')}
                  >
                    Remove
                  </Button>
                </div>
              </section>
            )}
          </div>

          <footer className="space-y-3 border-t px-6 py-4">
            {problem && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {problem}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => leave(onClose)}>
                Cancel
              </Button>
              <Button type="submit" form={`${id}-form`} disabled={isSaving}>
                {isSaving ? 'Saving…' : person ? 'Save' : 'Add person'}
              </Button>
            </div>
          </footer>
        </SheetContent>
      </Sheet>

      <DiscardDialog next={next} onAnswered={() => setNext(null)} />
      {person && (
        <>
          <ConfirmDialog
            open={question === 'password'}
            onOpenChange={() => setQuestion(null)}
            title={`Make a new password for ${person.name}?`}
            description="The old password stops working, and they are signed out everywhere."
            confirmLabel="Make a new password"
            loading={newPassword.isPending}
            onConfirm={makePassword}
          />
          <ConfirmDialog
            open={question === 'block'}
            onOpenChange={() => setQuestion(null)}
            title={`Block ${person.name}?`}
            description="They are signed out and cannot sign in until you unblock them. Nothing is deleted."
            confirmLabel="Block"
            variant="destructive"
            loading={change.isPending}
            onConfirm={() => setStatus('inactive', `${person.name} is blocked`)}
          />
          <ConfirmDialog
            open={question === 'remove'}
            onOpenChange={() => setQuestion(null)}
            title={`Remove ${person.name}?`}
            description="They are signed out, lose their projects and leave this list. Their work stays. To bring them back, add the same email address again."
            confirmLabel="Remove"
            variant="destructive"
            loading={remove.isPending}
            onConfirm={() => run(() => remove.mutateAsync(person.id), `${person.name} is removed`)}
          />
        </>
      )}
    </>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
      {message}
    </p>
  );
}
