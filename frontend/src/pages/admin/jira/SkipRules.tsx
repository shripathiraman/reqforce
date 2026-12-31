import { useId, useRef, useState } from 'react';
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
  onAddingChange: (isAdding: boolean) => void;
  onChange: (conditions: SkipCondition[]) => void;
}

export function SkipRules({ conditions, isAdding, onAddingChange, onChange }: Props) {
  const addButton = useRef<HTMLButtonElement>(null);
  const focusAdd = () => requestAnimationFrame(() => addButton.current?.focus());
  const close = () => {
    onAddingChange(false);
    focusAdd();
  };

  return (
    <fieldset>
      <legend className="text-sm font-medium">Skip some tickets</legend>
      <p className="text-sm text-muted-foreground">
        A skipped ticket stays in the list, but AI does not read it.
      </p>
      <ul className="mt-2 divide-y border-y empty:hidden">
        {conditions.map((condition, index) => {
          const sentence = describeCondition(condition);
          return (
            <li key={sentence} className="flex items-center gap-3 py-1 text-sm">
              <span className="flex-1 break-words">{sentence}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove: ${sentence}`}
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
    </fieldset>
  );
}

function NewRule({
  onAdd,
  onCancel,
}: {
  onAdd: (condition: SkipCondition) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [field, setField] = useState('labels');
  const [operator, setOperator] = useState<ConditionOperator>('hasLabel');
  const [text, setText] = useState('');
  const [isMissing, setIsMissing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const operators = Object.entries(operatorLabels(field)).map(([value, label]) => ({ value, label }));

  const add = () => {
    const value = text.trim();
    if (!needsText(operator)) return onAdd({ field, operator });
    if (value) return onAdd({ field, operator, value });
    setIsMissing(true);
    input.current?.focus();
  };

  return (
    <div className="mt-3 space-y-3 rounded-lg border p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-field`}>Skip a ticket when its</Label>
          <PlainSelect
            id={`${id}-field`}
            className="mt-2"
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
            className="mt-2"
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
            className="mt-2"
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
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel this rule
        </Button>
        <Button type="button" size="sm" onClick={add}>
          Add
        </Button>
      </div>
    </div>
  );
}
