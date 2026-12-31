import { useId } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { Check } from '@/types/quality-rules.types';
import { describeCheck } from './wording';

interface Props {
  check: Check;
  canEdit: boolean;
  onChange: (check: Check) => void;
  onOpen: () => void;
  onRemove: () => void;
}

export function CheckRow({ check, canEdit, onChange, onOpen, onRemove }: Props) {
  const id = useId();
  const meaning = describeCheck(check);

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-sm font-medium">
          {check.name} {!check.enabled && <Badge variant="outline">Off</Badge>}{' '}
          {!canEdit && check.mustHave && <Badge>Must have</Badge>}
        </p>
        {meaning !== check.name && (
          <p className="mt-0.5 break-words text-sm text-muted-foreground">{meaning}</p>
        )}
      </div>
      {canEdit && (
        <div className="flex items-center gap-1">
          {check.enabled ? (
            <span className="mr-2 flex items-center gap-2">
              <Checkbox
                id={id}
                aria-label={`Must have: ${check.name}`}
                checked={check.mustHave}
                onCheckedChange={(checked) => onChange({ ...check, mustHave: checked === true })}
              />
              <label htmlFor={id} className="cursor-pointer py-1 text-sm">
                Must have
              </label>
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Turn on ${check.name}`}
              onClick={() => onChange({ ...check, enabled: true })}
            >
              Turn on
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            aria-label={`Change ${check.name}`}
            onClick={onOpen}
          >
            <Pencil className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            aria-label={`Remove ${check.name}`}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
