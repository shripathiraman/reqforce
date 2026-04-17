import { Card, CardContent } from '@/components/ui/card';
import { Database, AlertTriangle } from 'lucide-react';

interface UIStatesProps {
  state: 'empty' | 'error' | 'skeleton';
  errorMessage?: string;
}

export function UIStates({ state, errorMessage }: UIStatesProps) {
  if (state === 'empty') {
    return (
      <Card>
        <CardContent className="pt-12 pb-12 text-center">
          <Database className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No token usage records found for the selected filters</p>
        </CardContent>
      </Card>
    );
  }

  if (state === 'error') {
    return (
      <Card className="border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20">
        <CardContent className="pt-6">
          <div className="flex gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-800 dark:text-red-200">Error</p>
              <p className="text-sm text-red-700 dark:text-red-300">
                {errorMessage || 'Failed to load token usage data. Please try again.'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (state === 'skeleton') {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-muted animate-pulse rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return null;
}
