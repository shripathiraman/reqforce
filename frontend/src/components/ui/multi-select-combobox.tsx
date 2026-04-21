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

interface MultiSelectComboboxProps {
  /** All available options from the upstream source (e.g. Jira API) */
  options: string[];
  /** Currently selected values */
  selected: string[];
  /** Called whenever the selection changes */
  onChange: (values: string[]) => void;
  placeholder?: string;
  emptyText?: string;
  isLoading?: boolean;
  /** Allow user to add custom values not in `options` */
  allowCustom?: boolean;
  className?: string;
}

/**
 * A multi-select combobox with searchable dropdown and badge chips.
 * Supports custom value creation (press Enter inside the search input).
 */
export function MultiSelectCombobox({
  options,
  selected,
  onChange,
  placeholder = 'Select options...',
  emptyText = 'No options found.',
  isLoading = false,
  allowCustom = true,
  className,
}: MultiSelectComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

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
      // Avoid duplicates
      if (!selected.includes(trimmed)) {
        onChange([...selected, trimmed]);
      }
      setSearch('');
    }
  };

  // Merge API options with any custom selections
  const allOptions = Array.from(new Set([...options, ...selected]));

  const filtered = allOptions.filter((opt) =>
    opt.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className={cn('space-y-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn(
              'w-full justify-between font-normal',
              selected.length === 0 && 'text-muted-foreground',
            )}
          >
            <span className="truncate">
              {selected.length === 0
                ? placeholder
                : `${selected.length} selected`}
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
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Loading…
                </div>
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
                        const isSelected = selected.includes(opt);
                        return (
                          <CommandItem
                            key={opt}
                            value={opt}
                            onSelect={() => toggle(opt)}
                          >
                            <div
                              className={cn(
                                'mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                                isSelected
                                  ? 'bg-primary text-primary-foreground'
                                  : 'opacity-50',
                              )}
                            >
                              {isSelected && <CheckIcon className="h-3 w-3" />}
                            </div>
                            {opt}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  )}

                  {/* "Add custom" hint at the bottom when there are results */}
                  {filtered.length > 0 && allowCustom && search.trim() && !filtered.includes(search.trim()) && (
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

      {/* Selected badge chips */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((val) => (
            <Badge
              key={val}
              variant="secondary"
              className="gap-1 pr-1 pl-2 text-xs font-medium"
            >
              {val}
              <button
                type="button"
                aria-label={`Remove ${val}`}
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
