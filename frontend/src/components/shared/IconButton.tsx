/**
 * IconButton — Standardized icon-only button with accessible label.
 * Wraps Shadcn Button with size="icon" and ghost variant defaults.
 * Eliminates the three different bare button patterns across drawers.
 */

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/utils/cn';
import type { ButtonHTMLAttributes } from 'react';
import type { ReactNode } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible label — shown as tooltip and used for aria-label */
  label: string;
  /** Icon to render */
  children: ReactNode;
  /** Shadcn button variant */
  variant?: 'ghost' | 'outline' | 'secondary' | 'default' | 'destructive';
  /** Tailwind classes to merge */
  className?: string;
  /** Whether to show a tooltip on hover (default: true) */
  showTooltip?: boolean;
}

export function IconButton({
  label,
  children,
  variant = 'ghost',
  className,
  showTooltip = true,
  disabled,
  ...props
}: IconButtonProps) {
  const btn = (
    <Button
      variant={variant}
      size="icon"
      aria-label={label}
      disabled={disabled}
      className={cn('h-8 w-8', className)}
      {...props}
    >
      {children}
    </Button>
  );

  if (!showTooltip) return btn;

  return (
    <TooltipProvider delayDuration={400}>
      <Tooltip>
        <TooltipTrigger asChild>{btn}</TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
