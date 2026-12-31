import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAvailableProjects } from '@/hooks/useJira';
import type { AvailableProject } from '@/types/jira.types';
import { getErrorMessage } from '@/utils/http';
import { PlainSelect } from '@/components/shared/PlainSelect';
import { projectName } from './wording';

interface Props {
  selected: AvailableProject | null;
  onSelect: (project: AvailableProject) => void;
}

/** Pick a project from the list that Jira gives, or type its key if it is not there. */
export function ProjectPicker({ selected, onSelect }: Props) {
  const id = useId();
  const { data: projects = [], isPending, error } = useAvailableProjects(true);
  const [isTyping, setIsTyping] = useState(false);
  const [key, setKey] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const showInput = isTyping || !!error || (!isPending && !projects.length);

  if (isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Asking Jira for its projects…
      </p>
    );
  }

  const submitKey = () => {
    const wanted = key.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]*$/.test(wanted)) {
      return setProblem('A key has letters and digits, such as DM.');
    }
    onSelect(projects.find((p) => p.key === wanted) ?? { key: wanted, name: wanted });
  };

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          The list of projects could not be loaded. {getErrorMessage(error, '')}
        </p>
      )}
      {projects.length > 0 && !isTyping && (
        <div>
          <Label htmlFor={`${id}-project`}>Jira project</Label>
          <PlainSelect
            id={`${id}-project`}
            className="mt-2"
            placeholder="Choose a project"
            value={projects.some((p) => p.key === selected?.key) ? (selected?.key ?? '') : ''}
            options={projects.map((p) => ({ value: p.key, label: projectName(p.name, p.key) }))}
            onChange={(value) => {
              const project = projects.find((p) => p.key === value);
              if (project) onSelect(project);
            }}
          />
          <Button
            type="button"
            variant="link"
            className="h-auto px-0 py-1.5"
            onClick={() => {
              setIsTyping(true);
              requestAnimationFrame(() => input.current?.focus());
            }}
          >
            It is not in the list
          </Button>
        </div>
      )}
      {showInput && (
        <div>
          <Label htmlFor={`${id}-key`}>Project key</Label>
          <div className="mt-2 flex gap-2">
            <Input
              id={`${id}-key`}
              ref={input}
              placeholder="Such as DM"
              maxLength={50}
              value={key}
              aria-invalid={!!problem}
              aria-describedby={`${id}-hint`}
              onChange={(event) => {
                setKey(event.target.value);
                setProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                submitKey();
              }}
            />
            <Button type="button" variant="outline" onClick={submitKey}>
              Continue
            </Button>
          </div>
          <p
            id={`${id}-hint`}
            role={problem ? 'alert' : undefined}
            className={`mt-1 text-sm ${problem ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}`}
          >
            {problem ?? 'The letters in front of the ticket numbers, such as DM in DM-12.'}
          </p>
        </div>
      )}
    </div>
  );
}
