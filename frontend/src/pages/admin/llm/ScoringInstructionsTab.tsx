import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useSaveTemplatePrompt, useTemplatePrompt, useTemplates } from '@/hooks/useScoringConfig';
import { getErrorMessage } from '@/utils/http';

const MAX_LENGTH = 20_000;

export function ScoringInstructionsTab() {
  const id = useId();
  const { data: templates, isError, refetch } = useTemplates();
  const [chosen, setChosen] = useState<string | null>(null);
  // Per rule set, so that switching loses nothing
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const selected = chosen ?? templates?.find((template) => template.isStandard)?.id ?? '';
  const prompt = useTemplatePrompt(selected);
  const save = useSaveTemplatePrompt();

  if (isError || prompt.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-4">
        <p>The instructions could not be loaded.</p>
        <Button variant="outline" onClick={() => (isError ? refetch() : prompt.refetch())}>
          Try again
        </Button>
      </div>
    );
  }
  if (!templates) return <p role="status">Loading the instructions…</p>;

  const text = drafts[selected] ?? prompt.data ?? '';
  const isChanged = prompt.data !== undefined && text !== prompt.data;

  const submit = () =>
    save.mutate(
      { id: selected, prompt: text },
      {
        onSuccess: ({ synced }) => {
          if (synced) toast.success('Instructions saved');
          else
            toast.warning(
              'Saved here, but Langfuse still has the old text, and scoring uses that. Save again when Langfuse is back.',
            );
        },
      },
    );

  return (
    <div className="max-w-3xl space-y-5">
      <p className="text-sm text-muted-foreground">
        What the AI should know about the business when it scores a ticket. The checks themselves are
        under Quality Rules.
      </p>
      <div>
        <Label htmlFor={`${id}-rules`}>Rules</Label>
        <Select
          value={selected}
          onValueChange={(value) => {
            save.reset();
            setChosen(value);
          }}
        >
          <SelectTrigger id={`${id}-rules`} className="mt-2 max-w-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {templates.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor={`${id}-text`}>Instructions for the AI</Label>
        <Textarea
          id={`${id}-text`}
          className="mt-2 min-h-64"
          maxLength={MAX_LENGTH}
          disabled={prompt.isPending}
          value={text}
          onChange={(event) => setDrafts({ ...drafts, [selected]: event.target.value })}
        />
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {getErrorMessage(save.error, 'The instructions could not be saved.')}
        </p>
      )}
      <Button onClick={submit} disabled={!isChanged || save.isPending}>
        {save.isPending ? 'Saving…' : 'Save instructions'}
      </Button>
    </div>
  );
}
