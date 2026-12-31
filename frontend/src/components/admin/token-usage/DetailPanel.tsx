import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { TokenUsageDto } from '@/types/token-usage.types';
import { cn } from '@/utils/cn';
import { formatActionType } from '@/utils/action-type';

interface DetailPanelProps {
  record: TokenUsageDto | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  /** Where the open item stands in the list, counted from 1 */
  position?: number;
  total?: number;
}

export function DetailPanel({
  record,
  isOpen,
  onClose,
  onNavigate,
  position = 0,
  total = 0,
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
        <DrawerHeader
          title="Token Usage Detail"
          description="View detailed metrics for this LLM request."
          hideDescription
          steps={
          onNavigate && {
            noun: 'record',
            name: record?.model,
            position,
            total,
            onStep: (direction) => onNavigate(direction === 1 ? 'next' : 'prev'),
          }
        }
        >
          {record && (
            <>
              <div className="flex items-center justify-between px-4 pb-3 sm:px-6">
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
            </>
          )}
        </DrawerHeader>

        {record ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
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
