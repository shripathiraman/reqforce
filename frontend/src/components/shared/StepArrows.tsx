import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface Steps<Item> {
  /** Counted from 1 */
  position: number;
  total: number;
  /** Opens the neighbour and returns it, or nothing if there is none to open */
  onStep: (direction: 1 | -1) => Promise<Item | undefined>;
}

interface Props {
  /** What the arrows go through, such as "project" */
  noun: string;
  name: string;
  position: number;
  total: number;
  onStep: (direction: 1 | -1) => void;
}

/** Previous and next, for a panel that shows one item of a list. */
export function StepArrows({ noun, name, position, total, onStep }: Props) {
  // Not `disabled`, because a button that is disabled while it has the focus loses it
  const arrow = (direction: 1 | -1, isEnd: boolean) => ({
    type: 'button' as const,
    variant: 'ghost' as const,
    size: 'icon' as const,
    'aria-disabled': isEnd,
    className: 'aria-disabled:cursor-default aria-disabled:opacity-40',
    onClick: () => !isEnd && onStep(direction),
  });
  return (
    <div className="-ml-2 mb-2 flex items-center gap-1">
      <Button aria-label={`Previous ${noun}`} {...arrow(-1, position <= 1)}>
        <ChevronUp aria-hidden />
      </Button>
      <Button aria-label={`Next ${noun}`} {...arrow(1, position >= total)}>
        <ChevronDown aria-hidden />
      </Button>
      <p role="status" aria-label="Position" className="ml-1 text-sm text-muted-foreground">
        <span className="sr-only">{name}, </span>
        {`${position} of ${total}`}
      </p>
    </div>
  );
}
