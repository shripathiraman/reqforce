import { useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { Control } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSaveLimits } from '@/hooks/useQualityRules';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import type { ScoreLimits } from '@/types/quality-rules.types';
import { getErrorMessage } from '@/utils/http';

const HIGHEST = 9;

const schema = z
  .object({ rejectedUpTo: z.number(), readyFrom: z.number() })
  .refine(({ rejectedUpTo, readyFrom }) => rejectedUpTo < readyFrom, {
    path: ['readyFrom'],
    message: 'The score for test cases must be higher than the score for rejected tickets.',
  });

const range = (from: number, to: number) => (from === to ? `${from}` : `${from} to ${to}`);

function steps({ rejectedUpTo, readyFrom }: ScoreLimits) {
  const review = {
    scores: range(rejectedUpTo + 1, readyFrom - 1),
    next: 'A person reviews the ticket',
  };
  return [
    { scores: range(0, rejectedUpTo), next: 'Rejected' },
    ...(readyFrom - rejectedUpTo > 1 ? [review] : []),
    { scores: range(readyFrom, HIGHEST), next: 'Test cases are written' },
  ];
}

export function ScoreLimitsSection({ limits, canEdit }: { limits: ScoreLimits; canEdit: boolean }) {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <section aria-labelledby="after-scoring" className="rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="after-scoring" className="text-lg font-semibold">
            After scoring
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The score, from 0 to {HIGHEST}, decides what happens next. This is the same for every
            project.
          </p>
        </div>
        {canEdit && (
          <Button variant="outline" aria-label="Edit score limits" onClick={() => setIsEditing(true)}>
            Edit
          </Button>
        )}
      </div>
      <ul className="mt-5 grid gap-x-10 gap-y-3 sm:grid-cols-3">
        {steps(limits).map(({ scores, next }) => (
          <li key={next} className="border-t pt-3">
            <span className="block text-lg font-semibold tabular-nums">{scores}</span>
            <span className="text-sm text-muted-foreground">{next}</span>
          </li>
        ))}
      </ul>
      {isEditing && <LimitsDialog limits={limits} onClose={() => setIsEditing(false)} />}
    </section>
  );
}

function LimitsDialog({ limits, onClose }: { limits: ScoreLimits; onClose: () => void }) {
  const save = useSaveLimits();
  const returnFocus = useReturnFocus();
  const form = useForm<ScoreLimits>({ resolver: zodResolver(schema), defaultValues: limits });
  const values = useWatch({ control: form.control }) as ScoreLimits;
  const problem =
    form.formState.errors.readyFrom?.message ??
    (save.isError ? getErrorMessage(save.error, 'The limits could not be saved.') : null);

  const submit = form.handleSubmit((changed) =>
    save.mutate(changed, {
      onSuccess: () => {
        toast.success('Score limits saved');
        onClose();
      },
    }),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent {...returnFocus}>
        <DialogTitle>Score limits</DialogTitle>
        <DialogDescription>
          They count for every project, from the next time a ticket is scored.
        </DialogDescription>
        <form onSubmit={submit} noValidate className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <ScoreSelect control={form.control} name="rejectedUpTo" label="Reject a ticket up to" from={0} />
            <ScoreSelect control={form.control} name="readyFrom" label="Write test cases from" from={1} />
          </div>
          {values.readyFrom - values.rejectedUpTo > 1 && (
            <p className="text-sm text-muted-foreground">
              A person reviews a ticket with a score of{' '}
              {range(values.rejectedUpTo + 1, values.readyFrom - 1)}.
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ScoreSelect({
  control,
  name,
  label,
  from,
}: {
  control: Control<ScoreLimits>;
  name: keyof ScoreLimits;
  label: string;
  /** Each limit has 9 possible scores */
  from: number;
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <Select value={String(field.value)} onValueChange={(value) => field.onChange(Number(value))}>
            <SelectTrigger ref={field.ref} id={id} className="mt-2" aria-invalid={fieldState.invalid}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: HIGHEST }, (_, index) => String(from + index)).map((score) => (
                <SelectItem key={score} value={score}>
                  {score}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </div>
  );
}
