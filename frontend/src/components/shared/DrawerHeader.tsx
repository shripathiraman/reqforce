import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { StepArrows } from '@/components/shared/StepArrows';
import { Button } from '@/components/ui/button';
import { SheetClose, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/utils/cn';

export interface DrawerSteps {
  /** What the arrows go through, such as "project" */
  noun: string;
  /** The open item, read out with its position */
  name?: string;
  /** Counted from 1. The arrows are hidden when the item is not in the list */
  position: number;
  total: number;
  onStep: (direction: 1 | -1) => void;
}

interface Props {
  title: ReactNode;
  description?: ReactNode;
  /** Keeps the description for screen readers only */
  hideDescription?: boolean;
  steps?: DrawerSteps;
  /** Extra rows, such as badges, below the title */
  children?: ReactNode;
}

/**
 * The top of every right-side drawer: arrows, title, close.
 * Both side columns are equally wide, so the title is centred in the drawer.
 * The SheetContent around it needs `hideCloseButton`.
 */
export function DrawerHeader({ title, description, hideDescription, steps, children }: Props) {
  const arrows = steps && steps.position > 0 ? steps : undefined;
  return (
    <header className="shrink-0 border-b bg-background">
      <div
        className={cn(
          'grid items-center gap-x-2 px-4 py-3 sm:px-6',
          arrows
            ? 'grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] sm:grid-cols-[8.5rem_minmax(0,1fr)_8.5rem]'
            : 'grid-cols-[2rem_minmax(0,1fr)_2rem]',
        )}
      >
        <div>{arrows && <StepArrows {...arrows} />}</div>
        <SheetTitle className="break-words text-center text-base leading-snug">{title}</SheetTitle>
        <SheetClose asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8 justify-self-end" aria-label="Close">
            <X aria-hidden />
          </Button>
        </SheetClose>
      </div>
      {description && (
        <SheetDescription
          className={hideDescription ? 'sr-only' : '-mt-1 break-words px-4 pb-3 text-center sm:px-6'}
        >
          {description}
        </SheetDescription>
      )}
      {children}
    </header>
  );
}
