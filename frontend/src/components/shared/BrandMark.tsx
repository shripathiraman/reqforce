import { useBranding } from '@/providers/BrandingProvider';
import { cn } from '@/utils/cn';

/** The icon of the app, or the first letter of its name. The name always stands next to it. */
export function BrandMark({ className }: { className?: string }) {
  const { appName, logo } = useBranding();

  if (logo) {
    return <img src={logo} alt="" className={cn('h-9 w-9 shrink-0 object-contain', className)} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground',
        className,
      )}
    >
      {[...appName][0]?.toUpperCase()}
    </span>
  );
}
