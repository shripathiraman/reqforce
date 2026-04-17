import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { TokenUsageDto } from '@/types/token-usage.types';

interface DetailPanelProps {
  record: TokenUsageDto | null;
  isOpen: boolean;
  onClose: () => void;
}

export function DetailPanel({ record, isOpen, onClose }: DetailPanelProps) {
  if (!record) return null;

  const statusColors: Record<string, string> = {
    success: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-300',
    failed: 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-300',
    timeout: 'bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-300',
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleString();
  };

  const formatActionType = (type: string) => {
    return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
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
    <div className="grid grid-cols-3 gap-4 py-3 border-b last:border-0">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <span className={mono ? 'font-mono text-xs col-span-2' : 'text-sm col-span-2'}>{value}</span>
    </div>
  );

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:w-96 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Token Usage Details</SheetTitle>
        </SheetHeader>

        <div className="space-y-6 mt-6">
          <div>
            <Badge className={statusColors[record.status]}>
              {record.status.toUpperCase()}
            </Badge>
          </div>

          <Card>
            <CardContent className="p-4">
              <h3 className="font-semibold text-sm mb-4">Request Information</h3>
              <div>
                <DetailRow label="Date Time" value={formatDate(record.createdAt)} />
                <DetailRow label="Provider" value={record.provider.toUpperCase()} />
                <DetailRow label="Model" value={record.model} mono={true} />
                <DetailRow label="Action Type" value={formatActionType(record.actionType)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <h3 className="font-semibold text-sm mb-4">User Information</h3>
              <div>
                <DetailRow label="User Name" value={record.userName || 'N/A'} />
                <DetailRow label="User Email" value={record.userEmail || 'N/A'} />
                <DetailRow label="User ID" value={record.userId.slice(0, 12)} mono={true} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <h3 className="font-semibold text-sm mb-4">Usage Metrics</h3>
              <div>
                <DetailRow label="Input Tokens" value={record.inputTokens.toLocaleString()} />
                <DetailRow label="Output Tokens" value={record.outputTokens.toLocaleString()} />
                <DetailRow
                  label="Total Tokens"
                  value={(record.inputTokens + record.outputTokens).toLocaleString()}
                />
                <DetailRow label="Cost" value={`€${record.costEuro.toFixed(6)}`} />
                <DetailRow label="Latency" value={`${record.latencyMs}ms`} />
              </div>
            </CardContent>
          </Card>

          {record.relatedEntityType && (
            <Card>
              <CardContent className="p-4">
                <h3 className="font-semibold text-sm mb-4">Related Entity</h3>
                <div>
                  <DetailRow
                    label="Entity Type"
                    value={record.relatedEntityType.replace(/_/g, ' ').toUpperCase()}
                  />
                  {record.relatedEntityId && (
                    <DetailRow label="Entity ID" value={record.relatedEntityId.slice(0, 12)} mono={true} />
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
