import { useId, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';

const SEARCH_FROM = 9;

interface Option {
  value: string;
  label: string;
  hint?: string;
}

interface Props {
  legend: string;
  hint: string;
  options: Option[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function CheckList({ legend, hint, options, selected, onChange }: Props) {
  const id = useId();
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const shown = options.filter(({ label, hint: more = '' }) =>
    `${label} ${more}`.toLowerCase().includes(wanted),
  );

  return (
    <fieldset aria-describedby={`${id}-hint`}>
      <legend className="text-sm font-medium">{legend}</legend>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {hint}
      </p>
      {options.length >= SEARCH_FROM && (
        <Input
          type="search"
          className="mt-2"
          aria-label={`Find in ${legend.toLowerCase()}`}
          placeholder="Find"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div className="mt-2 grid max-h-56 gap-x-6 overflow-y-auto p-1 sm:grid-cols-2">
        {shown.map(({ value, label, hint: more }) => (
          <div key={value} className="flex items-center gap-3">
            <Checkbox
              id={`${id}-${value}`}
              checked={selected.includes(value)}
              onCheckedChange={(checked) =>
                onChange(
                  checked === true ? [...selected, value] : selected.filter((v) => v !== value),
                )
              }
            />
            <label htmlFor={`${id}-${value}`} className="min-w-0 flex-1 cursor-pointer py-1.5 text-sm">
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
