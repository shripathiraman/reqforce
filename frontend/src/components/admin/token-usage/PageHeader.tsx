import { Button } from '@/components/ui/button';
import { RefreshCcw } from 'lucide-react';
import { cn } from '@/utils/cn';

interface PageHeaderProps {
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function PageHeader({ onRefresh, isRefreshing }: PageHeaderProps) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div>
        <h1 className="text-4xl font-bold text-foreground">Token Usage Analytics</h1>
        <p className="text-muted-foreground mt-2">Monitor and analyze your AI token consumption and costs</p>
      </div>

      <div className="flex items-center gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={onRefresh} 
          disabled={isRefreshing}
          className="bg-white dark:bg-slate-900 shadow-sm border-slate-200 dark:border-slate-800"
        >
          <RefreshCcw className={cn("mr-2 h-4 w-4", isRefreshing && "animate-spin")} />
          Refresh
        </Button>
      </div>
    </div>
  );
}
