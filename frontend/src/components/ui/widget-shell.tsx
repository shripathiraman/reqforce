import { cn } from '@/utils/cn';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';

interface WidgetShellProps {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  children: ReactNode;
  className?: string;
}

export function WidgetShell({
  title,
  icon,
  action,
  isLoading,
  isError,
  errorMessage,
  children,
  className,
}: WidgetShellProps) {
  return (
    <Card className={cn("flex flex-col h-full", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-5 pt-4">
        <div className="flex items-center gap-2">
          {icon && <span className="text-muted-foreground">{icon}</span>}
          <CardTitle className="text-sm font-medium">{title}</CardTitle>
        </div>
        {action}
      </CardHeader>
      <CardContent className="px-5 pb-4 flex-1 flex flex-col">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : isError ? (
          <div className="flex items-center gap-2 py-4 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4" />
            <span>{errorMessage || 'Failed to load'}</span>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}
