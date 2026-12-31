import { useId } from 'react';
import type { ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useJiraWorkspaceConfig } from '@/hooks/useJira';
import { useSaveConnection, useTestConnection } from '@/hooks/useJiraMutations';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import type { JiraConnection, JiraWorkspaceConfig } from '@/types/jira.types';
import { getErrorMessage } from '@/utils/http';
import { PlainSelect } from './PlainSelect';
import { INTERVALS } from './wording';

const schema = z.object({
  jiraBaseUrl: z
    .string()
    .trim()
    .regex(/^https:\/\/[^\s/]+/, 'Start with https://, such as https://your-company.atlassian.net.')
    .transform((address) => address.replace(/\/+$/, '')),
  serviceAccountEmail: z.email('Enter an email address.'),
  serviceAccountToken: z.string().trim(),
  intervalMinutes: z.number(),
});
type FormValues = z.input<typeof schema>;
type Settings = z.output<typeof schema>;

/** An empty token means that the saved one stays. */
const accountOf = ({ jiraBaseUrl, serviceAccountEmail, serviceAccountToken }: Settings) => ({
  jiraBaseUrl,
  serviceAccountEmail,
  ...(serviceAccountToken && { serviceAccountToken }),
});

interface Props {
  connection: JiraConnection;
  onClose: () => void;
}

export function ConnectionSheet({ connection, onClose }: Props) {
  const returnFocus = useReturnFocus();
  const account = useJiraWorkspaceConfig();

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md" {...returnFocus}>
        <header className="border-b px-6 py-5 pr-12">
          <SheetTitle>Jira connection</SheetTitle>
          <SheetDescription className="mt-1">
            ReqForce uses one Jira account for every project. An account that can only read is
            enough.
          </SheetDescription>
        </header>
        {account.isPending && (
          <p role="status" className="p-6 text-sm text-muted-foreground">
            Loading…
          </p>
        )}
        {account.isError && (
          <p role="alert" className="p-6 text-sm text-red-700 dark:text-red-400">
            {getErrorMessage(account.error, 'The connection could not be loaded.')}
          </p>
        )}
        {account.data && (
          <ConnectionForm account={account.data} connection={connection} onClose={onClose} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function ConnectionForm({
  account,
  connection,
  onClose,
}: Props & { account: JiraWorkspaceConfig }) {
  const id = useId();
  const save = useSaveConnection();
  const test = useTestConnection();
  const form = useForm<FormValues, unknown, Settings>({
    resolver: zodResolver(schema),
    defaultValues: {
      jiraBaseUrl: account.jiraBaseUrl,
      serviceAccountEmail: account.serviceAccountEmail,
      serviceAccountToken: '',
      intervalMinutes: connection.intervalMinutes,
    },
  });

  const submit = form.handleSubmit((settings) =>
    save.mutate(
      {
        account: accountOf(settings),
        ...(settings.intervalMinutes !== connection.intervalMinutes && {
          intervalMinutes: settings.intervalMinutes,
        }),
      },
      {
        onSuccess: () => {
          toast.success('Jira connection saved');
          onClose();
        },
      },
    ),
  );
  const tryOut = form.handleSubmit((settings) => test.mutate(accountOf(settings)));

  const result = save.isError
    ? { success: false, message: getErrorMessage(save.error, 'The connection could not be saved.') }
    : test.isError
      ? { success: false, message: getErrorMessage(test.error, 'The test did not work.') }
      : test.data;

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
        <TextField form={form} name="jiraBaseUrl" label="Jira address" type="url">
          The start of the address in your browser when Jira is open.
        </TextField>
        <TextField form={form} name="serviceAccountEmail" label="Email of the Jira account" type="email" />
        <TextField form={form} name="serviceAccountToken" label="API token" type="password">
          {account.serviceAccountToken && 'Leave this empty to keep the saved token. '}
          Make one at id.atlassian.com, under Security. It is stored encrypted.
        </TextField>
        <div>
          <Label htmlFor={`${id}-interval`}>Check Jira</Label>
          <Controller
            control={form.control}
            name="intervalMinutes"
            render={({ field }) => (
              <PlainSelect
                id={`${id}-interval`}
                className="mt-2"
                value={String(field.value)}
                options={INTERVALS.map(({ minutes, label }) => ({ value: String(minutes), label }))}
                onChange={(value) => field.onChange(Number(value))}
              />
            )}
          />
        </div>
      </div>
      <footer className="space-y-3 border-t px-6 py-4">
        {result && (
          <p
            role={result.success ? 'status' : 'alert'}
            className={`text-sm ${result.success ? 'text-emerald-800 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}
          >
            {result.message}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            onClick={tryOut}
            disabled={test.isPending}
          >
            {test.isPending ? 'Testing…' : 'Test connection'}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </footer>
    </form>
  );
}

function TextField({
  form,
  name,
  label,
  type,
  children,
}: {
  form: UseFormReturn<FormValues, unknown, Settings>;
  name: 'jiraBaseUrl' | 'serviceAccountEmail' | 'serviceAccountToken';
  label: string;
  type: string;
  children?: ReactNode;
}) {
  const id = useId();
  const error = form.formState.errors[name];
  const described = [children && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete="off"
        className="mt-2"
        aria-invalid={!!error}
        aria-describedby={described || undefined}
        {...form.register(name)}
      />
      {children && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {children}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
          {error.message}
        </p>
      )}
    </div>
  );
}
