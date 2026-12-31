import { useEffect, useId, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ConditionOperator, SkipCondition } from '@/types/jira.types';
import { PlainSelect } from '@/components/shared/PlainSelect';
import { SKIP_FIELDS, describeCondition, needsText, operatorLabels } from './wording';

interface Props {
  conditions: SkipCondition[];
  isAdding: boolean;
  /** Counts the tries to save while a rule was open */
  blocked: number;
  onAddingChange: (isAdding: boolean) => void;
  onChange: (conditions: SkipCondition[]) => void;
}

export function SkipRules({ conditions, isAdding, blocked, onAddingChange, onChange }: Props) {
  const id = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const focusAdd = () => requestAnimationFrame(() => addButton.current?.focus());
  const close = () => {
    onAddingChange(false);
    focusAdd();
  };

  return (
    <div role="group" aria-label="Skip some tickets">
      {conditions.length > 0 && (
        <p id={`${id}-any`} className="text-sm font-medium">
          Skip a ticket if any of these is true
        </p>
      )}
      <ul aria-labelledby={`${id}-any`} className="mt-1 divide-y border-y empty:hidden">
        {conditions.map((condition, index) => {
          const sentence = describeCondition(condition);
          return (
            <li key={sentence} className="flex items-center gap-3 text-sm">
              <span className="flex-1 break-words">{sentence}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Remove rule: ${sentence}`}
                onClick={() => {
                  onChange(conditions.filter((_, i) => i !== index));
                  focusAdd();
                }}
              >
                <X className="h-4 w-4" aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
      {isAdding ? (
        <NewRule
          blocked={blocked}
          onCancel={close}
          onAdd={(condition) => {
            const isNew = !conditions.some((c) => describeCondition(c) === describeCondition(condition));
            if (isNew) onChange([...conditions, condition]);
            close();
          }}
        />
      ) : (
        <Button
          ref={addButton}
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => onAddingChange(true)}
        >
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          Add a rule
        </Button>
      )}
    </div>
  );
}

function NewRule({
  blocked,
  onAdd,
  onCancel,
}: {
  blocked: number;
  onAdd: (condition: SkipCondition) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [field, setField] = useState('labels');
  const [operator, setOperator] = useState<ConditionOperator>('hasLabel');
  const [text, setText] = useState('');
  const [isMissing, setIsMissing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!blocked) return;
    document.getElementById(`${id}-field`)?.focus({ preventScroll: true });
    // The message is below the choices, often under the fold. Test DOMs cannot scroll.
    document.getElementById(`${id}-blocked`)?.scrollIntoView?.({ block: 'nearest' });
  }, [blocked, id]);
  const operators = Object.entries(operatorLabels(field)).map(([value, label]) => ({ value, label }));

  const add = () => {
    const value = text.trim();
    if (!needsText(operator)) return onAdd({ field, operator });
    if (value) return onAdd({ field, operator, value });
    setIsMissing(true);
    input.current?.focus();
  };

  return (
    <div role="group" aria-label="New rule" className="mt-3 space-y-3 rounded-lg border p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-field`}>Field</Label>
          <PlainSelect
            id={`${id}-field`}
            className="mt-1.5 border-muted-foreground"
            describedBy={blocked ? `${id}-blocked` : undefined}
            value={field}
            options={Object.entries(SKIP_FIELDS).map(([value, label]) => ({ value, label }))}
            onChange={(value) => {
              setField(value);
              if (!operatorLabels(value)[operator]) setOperator('isEmpty');
            }}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-operator`}>Test</Label>
          <PlainSelect
            id={`${id}-operator`}
            className="mt-1.5 border-muted-foreground"
            value={operator}
            options={operators}
            onChange={(value) => setOperator(value as ConditionOperator)}
          />
        </div>
      </div>
      {needsText(operator) && (
        <div>
          <Label htmlFor={`${id}-text`}>Text</Label>
          <Input
            ref={input}
            id={`${id}-text`}
            className="mt-1.5 border-muted-foreground"
            maxLength={255}
            value={text}
            aria-invalid={isMissing}
            aria-describedby={isMissing ? `${id}-error` : undefined}
            onChange={(event) => {
              setText(event.target.value);
              setIsMissing(false);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              // Not the form around it
              event.preventDefault();
              add();
            }}
          />
          {isMissing && (
            <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
              Enter the text to look for.
            </p>
          )}
        </div>
      )}
      {blocked > 0 && (
        <p id={`${id}-blocked`} role="alert" className="text-sm text-red-700 dark:text-red-400">
          Add or cancel this rule before you save.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel rule
        </Button>
        <Button type="button" size="sm" onClick={add}>
          Add rule
        </Button>
      </div>
    </div>
  );
}
