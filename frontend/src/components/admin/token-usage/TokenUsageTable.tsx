import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TokenUsageDto } from '@/types/token-usage.types';

interface TokenUsageTableProps {
  records: TokenUsageDto[];
  isLoading?: boolean;
  currentPage: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  onRowClick: (record: TokenUsageDto) => void;
}

export function TokenUsageTable({
  records,
  isLoading,
  currentPage,
  limit,
  total,
  onPageChange,
  onLimitChange,
  onRowClick,
}: TokenUsageTableProps) {
  const statusColors: Record<string, string> = {
    success: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-300',
    failed: 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-300',
    timeout: 'bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-300',
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatActionType = (type: string) => {
    return type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const totalPages = Math.ceil(total / limit);
  const startIndex = (currentPage - 1) * limit + 1;
  const endIndex = Math.min(currentPage * limit, total);

  if (isLoading) {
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

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Token Usage Records</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-3 px-4 font-medium">Date</th>
                <th className="text-left py-3 px-4 font-medium">User</th>
                <th className="text-left py-3 px-4 font-medium">Provider</th>
                <th className="text-left py-3 px-4 font-medium">Model</th>
                <th className="text-left py-3 px-4 font-medium">Action Type</th>
                <th className="text-right py-3 px-4 font-medium">Tokens</th>
                <th className="text-right py-3 px-4 font-medium">Cost</th>
                <th className="text-right py-3 px-4 font-medium">Latency</th>
                <th className="text-left py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr
                  key={record.id}
                  className="border-b hover:bg-muted cursor-pointer"
                  onClick={() => onRowClick(record)}
                >
                  <td className="py-3 px-4">{formatDate(record.createdAt)}</td>
                  <td className="py-3 px-4">{record.userName || 'Unknown'}</td>
                  <td className="py-3 px-4">{record.provider.toUpperCase()}</td>
                  <td className="py-3 px-4 font-mono text-xs">{record.model}</td>
                  <td className="py-3 px-4">{formatActionType(record.actionType)}</td>
                  <td className="py-3 px-4 text-right">
                    {(record.inputTokens + record.outputTokens).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right">€{record.costEuro.toFixed(4)}</td>
                  <td className="py-3 px-4 text-right">{record.latencyMs}ms</td>
                  <td className="py-3 px-4">
                    <Badge className={statusColors[record.status]}>
                      {record.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="md:hidden space-y-4">
          {records.map((record) => (
            <Card
              key={record.id}
              className="cursor-pointer hover:bg-muted"
              onClick={() => onRowClick(record)}
            >
              <CardContent className="pt-6">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Date</span>
                    <span className="text-sm font-medium">{formatDate(record.createdAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">User</span>
                    <span className="text-sm font-medium">{record.userName || 'Unknown'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Provider</span>
                    <span className="text-sm font-medium">{record.provider}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Tokens</span>
                    <span className="text-sm font-medium">
                      {(record.inputTokens + record.outputTokens).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Cost</span>
                    <span className="text-sm font-medium">€{record.costEuro.toFixed(4)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <Badge className={statusColors[record.status]}>
                      {record.status}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-col gap-4 mt-6 pt-4 border-t sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <select
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="px-2 py-1 text-sm border rounded bg-background"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="text-sm text-muted-foreground">
            {startIndex}-{endIndex} of {total} records
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div className="flex items-center px-3 text-sm">
              Page {currentPage} of {totalPages}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
