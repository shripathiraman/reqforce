import { useState, useRef } from 'react';
import { CheckIcon, ChevronsUpDown, X, PlusCircle } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

type OptionItem = string | { value: string; label: string; badge?: string };

interface MultiSelectComboboxProps {
  options: OptionItem[];
  selected: string[];
  onChange: (values: string[]) => void;
  /** Accessible name. It is read out together with the number of selected values. */
  label: string;
  placeholder?: string;
  emptyText?: string;
  isLoading?: boolean;
  allowCustom?: boolean;
  className?: string;
}

function normalize(opt: OptionItem): { value: string; label: string; badge?: string } {
  return typeof opt === 'string' ? { value: opt, label: opt } : opt;
}

export function MultiSelectCombobox({
  options,
  selected,
  onChange,
  label,
  placeholder = 'Select options...',
  emptyText = 'No options found.',
  isLoading = false,
  allowCustom = true,
  className,
}: MultiSelectComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const normalizedOptions = options.map(normalize);
  const optionValues = new Set(normalizedOptions.map((o) => o.value));
  // Keep selected values that aren't in the options list (e.g. previously saved custom values)
  const extraSelected = selected
    .filter((v) => !optionValues.has(v))
    .map((v) => ({ value: v, label: v }));
  const allOptions = [...normalizedOptions, ...extraSelected];

  const labelFor = (value: string) => allOptions.find((o) => o.value === value)?.label ?? value;

  const toggle = (value: string) => {
    if (!value.trim()) return;
    const next = selected.includes(value)
      ? selected.filter((v) => v !== value)
      : [...selected, value];
    onChange(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!allowCustom) return;
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const trimmed = search.trim();
      if (!selected.includes(trimmed)) {
        onChange([...selected, trimmed]);
      }
      setSearch('');
    }
  };

  const filtered = allOptions.filter(
    (opt) =>
      opt.label.toLowerCase().includes(search.toLowerCase()) ||
      opt.value.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className={cn('space-y-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-label={`${label}, ${selected.length} selected`}
            aria-expanded={open}
            className={cn(
              'w-full justify-between font-normal',
              selected.length === 0 && 'text-muted-foreground',
            )}
          >
            <span className="truncate">
              {selected.length === 0 ? placeholder : `${selected.length} selected`}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>

        <PopoverContent
          className="w-[--radix-popover-trigger-width] p-0"
          align="start"
          side="bottom"
          sideOffset={4}
        >
          <Command shouldFilter={false}>
            <CommandInput
              ref={inputRef}
              placeholder={allowCustom ? 'Search or type to add...' : 'Search...'}
              value={search}
              onValueChange={setSearch}
              onKeyDown={handleKeyDown}
            />
            <CommandList>
              {isLoading ? (
                <div className="py-6 text-center text-sm text-muted-foreground">Loading…</div>
              ) : (
                <>
                  {filtered.length === 0 && !allowCustom && (
                    <CommandEmpty>{emptyText}</CommandEmpty>
                  )}

                  {filtered.length === 0 && allowCustom && search.trim() && (
                    <>
                      <CommandEmpty>{emptyText}</CommandEmpty>
                      <CommandSeparator />
                      <CommandGroup>
                        <CommandItem
                          value={search}
                          onSelect={() => {
                            toggle(search.trim());
                            setSearch('');
                          }}
                        >
                          <PlusCircle className="mr-2 h-4 w-4" />
                          Add &quot;{search.trim()}&quot;
                        </CommandItem>
                      </CommandGroup>
                    </>
                  )}

                  {filtered.length > 0 && (
                    <CommandGroup>
                      {filtered.map((opt) => {
                        const isSelected = selected.includes(opt.value);
                        return (
                          <CommandItem
                            key={opt.value}
                            value={opt.value}
                            onSelect={() => toggle(opt.value)}
                          >
                            <div
                              className={cn(
                                'mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary',
                                isSelected ? 'bg-primary text-primary-foreground' : 'opacity-50',
                              )}
                            >
                              {isSelected && <CheckIcon className="h-3 w-3" />}
                            </div>
                            <span className="flex-1 truncate">{opt.label}</span>
                            {opt.badge && (
                              <span className="ml-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                                {opt.badge}
                              </span>
                            )}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  )}

                  {filtered.length > 0 && allowCustom && search.trim() && !filtered.some((o) => o.value === search.trim()) && (
                    <>
                      <CommandSeparator />
                      <CommandGroup>
                        <CommandItem
                          value={`__create__${search}`}
                          onSelect={() => {
                            toggle(search.trim());
                            setSearch('');
                          }}
                        >
                          <PlusCircle className="mr-2 h-4 w-4" />
                          Add &quot;{search.trim()}&quot;
                        </CommandItem>
                      </CommandGroup>
                    </>
                  )}
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((val) => (
            <Badge key={val} variant="secondary" className="gap-1 pr-1 pl-2 text-xs font-medium">
              {labelFor(val)}
              <button
                type="button"
                aria-label={`Remove ${labelFor(val)}`}
                onClick={() => toggle(val)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20 transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
