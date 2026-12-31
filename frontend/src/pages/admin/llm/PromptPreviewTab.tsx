import { useId, useState } from 'react';
import { Copy } from 'lucide-react';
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
import { useJiraProjects, useJiraPromptPreview } from '@/hooks/useJira';
import type { PromptPreview } from '@/types/jira.types';
import { getErrorMessage } from '@/utils/http';

/** What AI gets when it reads a ticket. */
export function PromptPreviewTab() {
  const id = useId();
  const [projectKey, setProjectKey] = useState('');
  const { data: projects = [] } = useJiraProjects();
  const preview = useJiraPromptPreview(projectKey);

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-5">
      <div>
        <h2 id={`${id}-title`} className="text-base font-semibold">
          Prompt preview
        </h2>
        <p className="text-sm text-muted-foreground">
          What AI gets when it reads a ticket. It shows the ticket of the project that changed last,
          with the fields chosen in Connector Settings.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <Label htmlFor={`${id}-project`}>Project</Label>
          <Select value={projectKey} onValueChange={setProjectKey}>
            <SelectTrigger id={`${id}-project`} className="mt-2">
              <SelectValue placeholder="Choose a project" />
            </SelectTrigger>
            <SelectContent>
              {projects.map(({ projectKey: key, projectName }) => (
                <SelectItem key={key} value={key}>
                  {projectName} ({key})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {projectKey && (
          <Button variant="outline" onClick={() => preview.refetch()} disabled={preview.isFetching}>
            {preview.isFetching ? 'Loading…' : 'Refresh'}
          </Button>
        )}
      </div>
      {preview.isError && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {getErrorMessage(preview.error, 'The preview could not be loaded.')}
        </p>
      )}
      {preview.data && !preview.isError && <Preview preview={preview.data} />}
    </section>
  );
}

function Preview({ preview }: { preview: PromptPreview }) {
  const { fieldBreakdown, emptyFields } = preview;
  const groups = [
    { label: 'Main text', fields: fieldBreakdown.primary },
    { label: 'Background', fields: fieldBreakdown.context },
    { label: 'Not sent', fields: fieldBreakdown.excluded },
  ].filter(({ fields }) => fields.length);

  return (
    <div className="space-y-5">
      <p className="text-sm">
        {preview.sampleTicketKey
          ? `From ticket ${preview.sampleTicketKey}`
          : 'The project has no tickets in Jira, so this is an example.'}
      </p>
      {groups.length > 0 && (
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          {groups.map(({ label, fields }) => (
            <div key={label} className="contents">
              <dt className="font-medium">{label}</dt>
              <dd className="text-muted-foreground">
                {fields
                  .map((field) => (emptyFields.includes(field) ? `${field} (empty in this ticket)` : field))
                  .join(', ')}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <Text title="Ticket" text={preview.xml} />
      <Text title="Instructions" text={preview.systemPrompt} />
    </div>
  );
}

function Text({ title, text }: { title: string; text: string }) {
  const id = useId();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${title} copied`);
    } catch {
      toast.error('The browser did not allow copying.');
    }
  };
  return (
    <section aria-labelledby={id}>
      <div className="flex items-center justify-between">
        <h3 id={id} className="text-sm font-medium">
          {title}
        </h3>
        <Button variant="ghost" size="sm" aria-label={`Copy ${title.toLowerCase()}`} onClick={copy}>
          <Copy className="mr-2 h-4 w-4" aria-hidden />
          Copy
        </Button>
      </div>
      <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 font-mono text-xs">
        {text}
      </pre>
    </section>
  );
}
