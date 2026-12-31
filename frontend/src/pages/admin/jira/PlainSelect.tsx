import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Props {
  id?: string;
  /** Leave out when a visible label names it through `id` */
  label?: string;
  describedBy?: string;
  value: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
  onChange: (value: string) => void;
}

export function PlainSelect({
  id,
  label,
  describedBy,
  value,
  options,
  placeholder,
  className,
  onChange,
}: Props) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label={label} aria-describedby={describedBy} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
