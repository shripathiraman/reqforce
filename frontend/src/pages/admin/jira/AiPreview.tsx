import { useState } from 'react';
import { ChevronRight, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useJiraPromptPreview } from '@/hooks/useJira';
import type { FieldAssignment, JiraField } from '@/types/jira.types';
import { getErrorMessage } from '@/utils/http';
import { fieldName } from './wording';

interface Props {
  projectKey: string;
  /** As chosen on the panel, saved or not */
  fields: FieldAssignment[];
  /** What Jira has. Empty until it has answered. */
  available: JiraField[];
}

/** The text that AI gets for one ticket of the project. */
export function AiPreview({ projectKey, fields, available }: Props) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="-ml-3">
          <ChevronRight
            className={`mr-1 h-4 w-4 motion-safe:transition-transform ${isOpen ? 'rotate-90' : ''}`}
            aria-hidden
          />
          Preview what AI reads
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        <TicketText projectKey={projectKey} fields={fields} available={available} />
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Asks Jira only while the preview is open. */
function TicketText({ projectKey, fields, available }: Props) {
  const { data, error, isError, isPending, refetch } = useJiraPromptPreview(projectKey, fields);

  if (isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Asking Jira for a ticket…
      </p>
    );
  }
  if (isError) {
    return (
      <div>
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          The preview could not be loaded. {getErrorMessage(error, '')}
        </p>
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.xml);
      toast.success('Copied');
    } catch {
      toast.error('Copying did not work. Select the text and copy it.');
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {data.sampleTicketKey
          ? `From ticket ${data.sampleTicketKey}, as Jira has it now. When AI processes a ticket, it reads the copy saved in ReqForce, which can be older.`
          : 'Jira has no ticket for this yet, so this is an example.'}
      </p>
      {data.emptyFields.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Empty in this ticket:{' '}
          {data.emptyFields.map((field) => fieldName(field, available)).join(', ')}
        </p>
      )}
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium">
          Ticket text
        </h4>
        <Button type="button" variant="ghost" size="sm" aria-label="Copy ticket text" onClick={copy}>
          <Copy className="mr-2 h-4 w-4" aria-hidden />
          Copy
        </Button>
      </div>
      <pre className="whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 font-mono text-xs">
        {data.xml}
      </pre>
    </div>
  );
}
