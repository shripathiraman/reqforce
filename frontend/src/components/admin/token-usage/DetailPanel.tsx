import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { X, ChevronUp, ChevronDown } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { TokenUsageDto } from '@/types/token-usage.types';
import { cn } from '@/utils/cn';
import { formatActionType } from '@/utils/action-type';

interface DetailPanelProps {
  record: TokenUsageDto | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

export function DetailPanel({
  record,
  isOpen,
  onClose,
  onNavigate,
  hasPrev = false,
  hasNext = false,
}: DetailPanelProps) {
  const statusColors: Record<string, string> = {
    success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    failed: 'bg-red-500/10 text-red-700 dark:text-red-400',
    timeout: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const DetailRow = ({
    label,
    value,
    mono,
  }: {
    label: string;
    value: React.ReactNode;
    mono?: boolean;
  }) => (
    <div className="grid grid-cols-3 gap-4 py-3 border-b last:border-0 border-border/40">
      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</span>
      <span className={cn('text-sm col-span-2 text-foreground font-medium', mono && 'font-mono text-xs')}>{value}</span>
    </div>
  );

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl flex flex-col p-0 gap-0 overflow-hidden"
        hideCloseButton
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Token Usage Detail</SheetTitle>
          <SheetDescription>View detailed metrics for this LLM request.</SheetDescription>
        </SheetHeader>

        {record ? (
          <div className="flex flex-col h-full overflow-hidden">
            {/* Standard Header Row 1 */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasPrev || !onNavigate}
                    onClick={() => hasPrev && onNavigate && onNavigate('prev')}
                    title="Previous record"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasNext || !onNavigate}
                    onClick={() => hasNext && onNavigate && onNavigate('next')}
                    title="Next record"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mx-auto text-sm font-bold text-foreground">
                  Token Usage Detail
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={onClose}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Standard Header Row 2 */}
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="flex items-center gap-3 overflow-hidden">
                  <h3 className="text-xs font-mono text-foreground truncate max-w-[200px]">
                    {record.model}
                  </h3>
                  <Badge variant="outline" className="shadow-none text-[10px] font-bold h-5 px-1.5 uppercase">
                    {record.provider}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge className={cn('shadow-none text-[10px] font-bold h-5 px-1.5', statusColors[record.status])}>
                    {record.status.toUpperCase()}
                  </Badge>
                </div>
              </div>

              {/* Sub-header info */}
              <div className="px-6 pb-4">
                <p className="text-xs font-mono text-muted-foreground text-center truncate">
                  ID: {record.id}
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid gap-6">
                <Card className="shadow-none border-border/60">
                  <CardContent className="p-4">
                    <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Request Information</h3>
                    <div className="divide-y divide-border/30">
                      <DetailRow label="Date Time" value={formatDate(record.createdAt)} />
                      <DetailRow label="Action Type" value={formatActionType(record.actionType)} />
                      <DetailRow label="Latency" value={`${record.latencyMs}ms`} />
                    </div>
                  </CardContent>
                </Card>

                <Card className="shadow-none border-border/60">
                  <CardContent className="p-4">
                    <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Usage & Cost</h3>
                    <div className="divide-y divide-border/30">
                      <DetailRow label="Input Tokens" value={record.inputTokens.toLocaleString()} />
                      <DetailRow label="Output Tokens" value={record.outputTokens.toLocaleString()} />
                      <DetailRow label="Saved Cache" value={record.cachedInputTokens.toLocaleString()} />
                      <DetailRow label="Cache Hit" value={record.isCached ? 'Yes' : 'No'} />
                      <DetailRow
                        label="Total Tokens"
                        value={(record.inputTokens + record.outputTokens).toLocaleString()}
                      />
                      <DetailRow label="Estimated Cost" value={`€${record.costEuro.toFixed(6)}`} />
                    </div>
                  </CardContent>
                </Card>

                <Card className="shadow-none border-border/60">
                  <CardContent className="p-4">
                    <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-4">User Details</h3>
                    <div className="divide-y divide-border/30">
                      <DetailRow label="Name" value={record.userName || 'N/A'} />
                      <DetailRow label="Email" value={record.userEmail || 'N/A'} />
                      <DetailRow label="User ID" value={record.userId} mono={true} />
                    </div>
                  </CardContent>
                </Card>

                {record.relatedEntityType && (
                  <Card className="shadow-none border-border/60">
                    <CardContent className="p-4">
                      <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-4">Related Entity</h3>
                      <div className="divide-y divide-border/30">
                        <DetailRow
                          label="Entity Type"
                          value={record.relatedEntityType.replace(/_/g, ' ').toUpperCase()}
                        />
                        {record.relatedEntityId && (
                          <DetailRow label="Entity ID" value={record.relatedEntityId} mono={true} />
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            No record selected.
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
