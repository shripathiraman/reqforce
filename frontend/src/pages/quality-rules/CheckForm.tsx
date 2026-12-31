import { useEffect, useId, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Check } from '@/types/quality-rules.types';
import {
  describeCheck,
  describeDraft,
  LISTS,
  PLACES,
  splitWords,
  TESTS,
  toConditions,
  toDraft,
} from './wording';
import type { CheckDraft, Place, Test } from './wording';

interface Props {
  /** Leave it out for a new check */
  check?: Check;
  onSubmit: (check: Check) => void;
  onCancel: () => void;
}

/** `name` is null as long as it follows from the rest. */
type FormValues = CheckDraft & { name: string | null };

const MAX_NAME = 120;
const MAX_WORDS = 50;

const schema = z
  .object({
    place: z.enum(Object.keys(PLACES) as [Place, ...Place[]]),
    test: z.enum(['old', ...Object.keys(TESTS)] as ['old', ...Test[]]),
    words: z.string(),
    count: z.number({ error: 'Enter a number.' }),
    name: z.string().max(MAX_NAME).nullable(),
  })
  .superRefine(({ test, words, count }, context) => {
    const fail = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    if (test === 'any' || test === 'all') {
      const found = splitWords(words);
      if (!found.length) fail('words', 'Enter at least one word.');
      if (found.length > MAX_WORDS) fail('words', `Use ${MAX_WORDS} words or fewer.`);
      if (found.some((word) => word.length > 200)) fail('words', 'One of the words is too long.');
    }
    if (test === 'atLeast' && (!Number.isInteger(count) || count < 1 || count > 100)) {
      fail('count', 'Enter a whole number from 1 to 100.');
    }
  });

const NEW: FormValues = { place: 'title', test: 'any', words: '', count: 1, name: null };

function startValues(check: Check | undefined): FormValues {
  if (!check) return NEW;
  const draft = toDraft(check);
  return { ...draft, name: describeDraft(draft) === check.name ? null : check.name };
}

export function CheckForm({ check, onSubmit, onCancel }: Props) {
  const id = useId();
  const first = useRef<HTMLButtonElement>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: startValues(check),
  });
  const { errors } = form.formState;
  const values = useWatch({ control: form.control }) as FormValues;
  const { place, test } = values;
  const isOld = test === 'old';
  const sentence = (isOld && check ? describeCheck(check) : describeDraft(values)).slice(0, MAX_NAME);

  useEffect(() => first.current?.focus(), []);

  const change = <K extends keyof FormValues>(field: K, value: FormValues[K]) =>
    form.setValue(field, value as never, { shouldValidate: form.formState.isSubmitted });

  const submit = form.handleSubmit((draft) => {
    const own = draft.name?.trim();
    onSubmit({
      id: check?.id ?? crypto.randomUUID(),
      enabled: check?.enabled ?? true,
      mustHave: check?.mustHave ?? false,
      name: own || sentence,
      ...(isOld && check
        ? { conditions: check.conditions, logicJoin: check.logicJoin }
        : toConditions(draft)),
    });
  });

  const tests = (Object.keys(TESTS) as Test[]).filter(
    (key) => key !== 'atLeast' || LISTS.includes(place),
  );

  const describe = (field: 'words' | 'count') => ({
    id: `${id}-${field}`,
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] && `${id}-${field}-error`,
  });
  const error = (field: 'words' | 'count') =>
    errors[field] && (
      <p id={`${id}-${field}-error`} role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
        {errors[field].message}
      </p>
    );

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={check ? `Change ${check.name}` : 'New check'}
      className="space-y-4 rounded-lg bg-muted/60 p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-place`}>Look at</Label>
          <Select
            value={place}
            onValueChange={(value: Place) => {
              change('place', value);
              if (isOld || (test === 'atLeast' && !LISTS.includes(value))) change('test', 'any');
            }}
          >
            <SelectTrigger ref={first} id={`${id}-place`} className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PLACES) as Place[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {PLACES[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor={`${id}-test`}>Passes if it</Label>
          <Select value={test} onValueChange={(value: Test) => change('test', value)}>
            <SelectTrigger id={`${id}-test`} className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {isOld && <SelectItem value="old">as it is now</SelectItem>}
              {tests.map((key) => (
                <SelectItem key={key} value={key}>
                  {TESTS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isOld && <p className="text-sm">{sentence}</p>}
      {(test === 'any' || test === 'all') && (
        <div>
          <Label htmlFor={`${id}-words`}>Words, separated by commas</Label>
          <Input {...describe('words')} className="mt-2" autoComplete="off" {...form.register('words')} />
          {error('words')}
        </div>
      )}
      {test === 'atLeast' && (
        <div>
          <Label htmlFor={`${id}-count`}>How many</Label>
          <Input
            {...describe('count')}
            type="number"
            min={1}
            max={100}
            className="mt-2 w-24"
            {...form.register('count', { valueAsNumber: true })}
          />
          {error('count')}
        </div>
      )}

      <div>
        <Label htmlFor={`${id}-check-name`}>Name of the check</Label>
        <Input
          id={`${id}-check-name`}
          className="mt-2"
          maxLength={MAX_NAME}
          autoComplete="off"
          aria-describedby={`${id}-check-name-help`}
          value={values.name ?? sentence}
          onChange={(event) => change('name', event.target.value)}
        />
        <p id={`${id}-check-name-help`} className="mt-1 text-sm text-muted-foreground">
          People see it on the ticket. Change it if you have better words.
        </p>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm">
          {check ? 'Update check' : 'Add check'}
        </Button>
      </div>
    </form>
  );
}
