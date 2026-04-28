import { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/utils/cn';
import { DEBOUNCE_DELAY } from '@/config/constants';

interface SearchInputProps {
  value?: string;
  placeholder?: string;
  onSearch: (value: string) => void;
  debounceMs?: number;
  className?: string;
}

export function SearchInput({
  value: controlledValue = '',
  placeholder = 'Search...',
  onSearch,
  debounceMs = DEBOUNCE_DELAY,
  className,
}: SearchInputProps) {
  const [value, setValue] = useState(controlledValue);
  const debouncedValue = useDebounce(value, debounceMs);
  const lastSearchedValue = useRef(controlledValue);
  const isFirstRender = useRef(true);

  // Sync internal state with prop
  useEffect(() => {
    if (controlledValue !== lastSearchedValue.current) {
      setValue(controlledValue);
      lastSearchedValue.current = controlledValue;
    }
  }, [controlledValue]);

  // Notify parent when debounced value changes
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    
    if (debouncedValue !== lastSearchedValue.current) {
      lastSearchedValue.current = debouncedValue;
      onSearch(debouncedValue);
    }
  }, [debouncedValue, onSearch]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
  };

  const handleClear = () => {
    setValue('');
    onSearch('');
  };

  return (
    <div className={cn('relative', className)}>
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        className="h-9 w-full rounded-md border bg-transparent pl-9 pr-8 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      />
      {value && (
        <button
          onClick={handleClear}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
