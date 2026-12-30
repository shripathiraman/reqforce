import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DEFAULT_BRANDING } from '@/config/brand.config';
import type { Branding } from '@/config/brand.config';
import { useBrandingSettings, useSaveBranding } from '@/hooks/useBrandingSettings';
import { isReadable, lightContrast, nearestReadable } from '@/utils/brandColor';
import { getErrorMessage } from '@/utils/http';
import { BrandingPreview } from './BrandingPreview';
import { checkIcon, toDataUrl } from './icon';

const HEX = /^#[0-9a-f]{6}$/i;

const schema = z.object({
  appName: z.string().trim().min(1, 'Enter a name.').max(40, 'Use 40 characters or fewer.'),
  tagline: z.string().trim().max(80, 'Use 80 characters or fewer.'),
  primaryColor: z
    .string()
    .regex(HEX, 'Enter a colour as # and six digits or letters from a to f, such as #7c3aed.')
    .toLowerCase()
    .refine((color) => !HEX.test(color) || isReadable(color), {
      error: ({ input }) =>
        `This colour is too light to read. Its contrast is ${lightContrast(String(input)).toFixed(1)}, and it needs 4.5.`,
    }),
  logo: z.string().nullable(),
});

export function BrandingPage() {
  const { data, isError, refetch } = useBrandingSettings();

  return (
    <PageContainer
      title="Branding"
      description="One look for everyone. Nothing changes for other people until you save."
    >
      {data ? (
        <BrandingForm saved={data} />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-4">
          <p>The branding could not be loaded.</p>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <p role="status" className="text-muted-foreground">
          Loading the branding…
        </p>
      )}
    </PageContainer>
  );
}

function BrandingForm({ saved }: { saved: Branding }) {
  const id = useId();
  const save = useSaveBranding();
  const [iconError, setIconError] = useState<string | null>(null);
  const form = useForm<Branding>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: saved,
  });
  const { dirtyFields, errors, isDirty, isValid } = form.formState;
  const values = useWatch({ control: form.control }) as Branding;
  const isColor = HEX.test(values.primaryColor);
  const color = isColor ? values.primaryColor.toLowerCase() : saved.primaryColor;

  const change = <K extends keyof Branding>(field: K, value: Branding[K]) =>
    form.setValue(field, value as never, { shouldDirty: true, shouldValidate: true });

  // Saving replaces all settings, so fields that were not touched follow what others save
  const shown = useRef(saved);
  useEffect(() => {
    if (shown.current === saved) return;
    shown.current = saved;
    const mine = form.getValues();
    const touched = (Object.keys(dirtyFields) as (keyof Branding)[]).filter(
      (field) => dirtyFields[field],
    );
    form.reset(saved);
    touched.forEach((field) =>
      form.setValue(field, mine[field] as never, { shouldDirty: true, shouldValidate: true }),
    );
  }, [saved, form, dirtyFields]);

  async function pickIcon(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const problem = await checkIcon(file);
    setIconError(problem);
    if (!problem) change('logo', await toDataUrl(file));
    // So that the same file can be chosen again after a correction
    input.value = '';
  }

  function fill(branding: Branding) {
    setIconError(null);
    (Object.keys(DEFAULT_BRANDING) as (keyof Branding)[]).forEach((field) =>
      change(field, branding[field]),
    );
  }

  const submit = form.handleSubmit((branding) =>
    save.mutate(branding, {
      onSuccess: (result) => {
        form.reset(result);
        toast.success('Branding saved');
      },
      onError: (error) => toast.error(getErrorMessage(error, 'The branding could not be saved')),
    }),
  );

  const describe = (field: string, error: unknown) => ({
    id: `${id}-${field}`,
    'aria-invalid': Boolean(error),
    'aria-describedby': `${id}-${field}-help${error ? ` ${id}-${field}-error` : ''}`,
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardContent className="space-y-6 pt-6">
          <Field
            id={`${id}-name`}
            label="App name"
            help="Shown next to the icon and in the browser tab. Up to 40 characters."
            error={errors.appName?.message}
          >
            <Input {...describe('name', errors.appName)} {...form.register('appName')} />
          </Field>

          <Field
            id={`${id}-tagline`}
            label="Tagline (optional)"
            help="A short line under the name. Leave it empty to show the name alone."
            error={errors.tagline?.message}
          >
            <Input {...describe('tagline', errors.tagline)} {...form.register('tagline')} />
          </Field>

          <div>
            <Field
              id={`${id}-color`}
              label="Colour code"
              help="The main colour, for buttons, links and the active menu item. The dark theme uses a lighter shade of it."
              error={errors.primaryColor?.message}
            >
              <div className="flex gap-2">
                <input
                  type="color"
                  aria-label="Pick a colour"
                  value={color}
                  onChange={(event) => change('primaryColor', event.target.value)}
                  className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
                <Input
                  {...describe('color', errors.primaryColor)}
                  {...form.register('primaryColor')}
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
            </Field>
            {isColor && !isReadable(color) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => change('primaryColor', nearestReadable(color))}
              >
                <span
                  aria-hidden="true"
                  className="mr-2 h-4 w-4 rounded-sm"
                  style={{ background: nearestReadable(color) }}
                />
                Use {nearestReadable(color)} instead
              </Button>
            )}
          </div>

          <div>
            <Field
              id={`${id}-icon`}
              label="Icon"
              help="A square PNG, 64 to 1024 pixels wide, up to 200 KB. Without one, the first letter of the name is shown."
              error={iconError ?? undefined}
            >
              <Input
                {...describe('icon', iconError)}
                type="file"
                accept="image/png"
                onChange={pickIcon}
                className="h-auto file:mr-3 file:text-foreground"
              />
            </Field>
            {values.logo && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => change('logo', null)}
              >
                Remove icon
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={!isDirty || !isValid || Boolean(iconError) || save.isPending}
            >
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty && !iconError}
              onClick={() => {
                form.reset(saved);
                setIconError(null);
              }}
            >
              Discard changes
            </Button>
            <Button type="button" variant="ghost" onClick={() => fill(DEFAULT_BRANDING)}>
              Use the Qyntra look
            </Button>
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby={`${id}-preview`} className="space-y-4">
        <h2 id={`${id}-preview`} className="text-lg font-semibold">
          Preview
        </h2>
        {(['light', 'dark'] as const).map((theme) => (
          <BrandingPreview
            key={theme}
            theme={theme}
            branding={{ ...values, primaryColor: color }}
          />
        ))}
      </section>
    </form>
  );
}

interface FieldProps {
  id: string;
  label: string;
  help: string;
  error?: string;
  children: React.ReactNode;
}

function Field({ id, label, help, error, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {help}
      </p>
      <p
        id={`${id}-error`}
        aria-live="polite"
        className="text-sm text-red-700 empty:hidden dark:text-red-300"
      >
        {error}
      </p>
    </div>
  );
}
