import { useId, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/cn';

const SEARCH_FROM = 9;

interface Option {
  value: string;
  label: string;
  hint?: string;
}

interface Props {
  legend: string;
  /** Left out when the text around the list says it */
  hint?: string;
  /** Lays the boxes out in rows that wrap, instead of columns */
  wrap?: boolean;
  /** Shown beside the legend, such as "1 selected", and announced when it changes */
  summary?: string;
  options: Option[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function CheckList({ legend, hint, wrap, summary, options, selected, onChange }: Props) {
  const id = useId();
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const shown = options.filter(({ label, hint: more = '' }) =>
    `${label} ${more}`.toLowerCase().includes(wanted),
  );

  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="text-sm font-medium">
        {legend}{' '}
        {summary && (
          <span aria-live="polite" className="ml-1 font-normal text-muted-foreground">
            {summary}
          </span>
        )}
      </legend>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {options.length >= SEARCH_FROM && (
        <Input
          type="search"
          className={cn('mt-2', wrap && 'border-muted-foreground')}
          aria-label={`Find in ${legend.toLowerCase()}`}
          placeholder="Find"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div
        className={cn(
          'max-h-56 overflow-y-auto p-1',
          wrap ? 'flex flex-wrap gap-x-5' : 'mt-2 grid gap-x-6 sm:grid-cols-2',
        )}
      >
        {shown.map(({ value, label, hint: more }) => (
          <div key={value} className={cn('flex items-center', wrap ? 'gap-2' : 'gap-3')}>
            <Checkbox
              id={`${id}-${value}`}
              checked={selected.includes(value)}
              onCheckedChange={(checked) =>
                onChange(
                  checked === true ? [...selected, value] : selected.filter((v) => v !== value),
                )
              }
            />
            <label htmlFor={`${id}-${value}`} className={cn('min-w-0 flex-1 cursor-pointer text-sm', wrap ? 'py-1' : 'py-1.5')}
            >
              {label}
              {more && <span className="block break-words text-muted-foreground">{more}</span>}
            </label>
          </div>
        ))}
      </div>
      {!shown.length && options.length > 0 && (
        <p className="text-sm text-muted-foreground">Nothing found.</p>
      )}
    </fieldset>
  );
}
