import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/utils/cn';

export interface FilterSelectOption {
  value: string | undefined | null;
  label: string;
}

interface FilterSelectProps {
  value: string | undefined | null;
  onValueChange: (value: string) => void;
  options: FilterSelectOption[];
  placeholder?: string;
  /** The name for screen readers */
  label?: string;
  className?: string;
  triggerClassName?: string;
}

// Radix UI SelectItem rejects empty-string values at runtime.
// We use this sentinel internally and translate at the boundary.
const ALL_SENTINEL = '__all__';

export function FilterSelect({
  value,
  onValueChange,
  options,
  placeholder = 'All',
  label,
  className,
  triggerClassName,
}: FilterSelectProps) {
  const toInternal = (v: string | undefined | null) => {
    if (v === '' || v === undefined || v === null) return ALL_SENTINEL;
    return String(v);
  };
  const toExternal = (v: string) => (v === ALL_SENTINEL ? '' : v);

  return (
    <div className={cn('min-w-[140px]', className)}>
      <Select value={toInternal(value)} onValueChange={(v) => onValueChange(toExternal(v))}>
        <SelectTrigger aria-label={label} className={cn('h-9 text-sm', triggerClassName)}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value || ALL_SENTINEL} value={toInternal(opt.value)}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
