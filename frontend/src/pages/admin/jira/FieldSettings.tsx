import { useId, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import type { FieldAssignment, FieldRole, JiraField, SystemColumn } from '@/types/jira.types';
import { PlainSelect } from '@/components/shared/PlainSelect';
import { COLUMNS, criteriaField, fieldName, withCriteriaField, writtenOut } from './wording';

const NONE = 'none';
const ROLES: { value: FieldRole; label: string }[] = [
  { value: 'primary', label: 'Main text' },
  { value: 'context', label: 'Background' },
  { value: 'excluded', label: 'Do not send' },
];

interface Props {
  fields: FieldAssignment[];
  /** What Jira has. Empty until it has answered. */
  available: JiraField[];
  onChange: (fields: FieldAssignment[]) => void;
}

/** Which Jira fields AI reads. */
export function FieldSettings({ fields, available, onChange }: Props) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const criteria = criteriaField(fields);
  const name = (fieldId: string) => fieldName(fieldId, available);
  const option = (fieldId: string) => ({ value: fieldId, label: name(fieldId) });

  const holders = available.filter((field) => field.custom).map((field) => field.id);
  if (criteria && !holders.includes(criteria)) holders.unshift(criteria);

  const written = writtenOut(fields);
  const others = written.filter((field) => field.id !== criteria);
  const unused = available.filter(
    // The title is always sent
    ({ id: fieldId }) => fieldId !== 'summary' && !written.some((field) => field.id === fieldId),
  );
  const change = (changed: FieldAssignment) =>
    onChange(written.map((field) => (field.id === changed.id ? changed : field)));

  return (
    <div className="space-y-2.5">
      <div>
        <Label htmlFor={`${id}-criteria`}>Which Jira field holds the acceptance criteria?</Label>
        <PlainSelect
          id={`${id}-criteria`}
          className="mt-1.5 border-muted-foreground"
          value={criteria ?? NONE}
          options={[{ value: NONE, label: 'None, they are in the description' }, ...holders.map(option)]}
          onChange={(value) => onChange(withCriteriaField(fields, value === NONE ? null : value))}
        />
      </div>

      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <div className="flex flex-wrap items-center gap-x-2">
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-3"
              aria-describedby={`${id}-names`}
            >
              <ChevronRight
                className={`mr-1 h-4 w-4 motion-safe:transition-transform ${isOpen ? 'rotate-90' : ''}`}
                aria-hidden
              />
              More fields
            </Button>
          </CollapsibleTrigger>
          <span id={`${id}-names`} className="min-w-0 break-words text-sm text-muted-foreground">
            {others.map((field) => name(field.id)).join(', ')}
          </span>
        </div>
        <CollapsibleContent className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground">
            AI always reads the title. It also reads these fields.
          </p>
          <ul className="divide-y border-y empty:hidden">
            {others.map((field) => (
              <li key={field.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-28 flex-1 break-words text-sm">{name(field.id)}</span>
                <PlainSelect
                  label={`How AI uses ${name(field.id)}`}
                  className="w-36 border-muted-foreground"
                  value={field.role}
                  options={ROLES}
                  onChange={(role) => change({ ...field, role: role as FieldRole })}
                />
                <PlainSelect
                  label={`What ${name(field.id)} fills in`}
                  className="w-44 border-muted-foreground"
                  value={field.mapTo ?? NONE}
                  options={[
                    { value: NONE, label: 'Fills in nothing' },
                    ...COLUMNS.map(({ value, label }) => ({ value, label: `Fills in ${label}` })),
                  ]}
                  onChange={(column) => {
                    const { id: fieldId, role } = field;
                    change({
                      id: fieldId,
                      role,
                      ...(column !== NONE && { mapTo: column as SystemColumn }),
                    });
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${name(field.id)}`}
                  // With no fields left, the usual ones would come back
                  disabled={written.length === 1}
                  onClick={() => {
                    onChange(written.filter(({ id: fieldId }) => fieldId !== field.id));
                    // The button goes with its row
                    requestAnimationFrame(() => document.getElementById(`${id}-add`)?.focus());
                  }}
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          {unused.length > 0 && (
            <PlainSelect
              id={`${id}-add`}
              className="border-muted-foreground"
              label="Add a field"
              placeholder="Add a field"
              value=""
              options={unused.map((field) => option(field.id))}
              onChange={(fieldId) => onChange([...written, { id: fieldId, role: 'primary' }])}
            />
          )}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
