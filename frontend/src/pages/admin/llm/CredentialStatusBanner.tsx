import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import type { ProviderStatus } from '@/hooks/useSettings';
import { useProviderStatuses } from '@/hooks/useSettings';
import { cn } from '@/utils/cn';
import { useNavigate } from 'react-router-dom';

export function CredentialStatusBanner() {
  const { data: statuses, isLoading } = useProviderStatuses();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/50 bg-muted/30 p-4 animate-pulse">
        <div className="h-5 w-48 bg-muted rounded" />
      </div>
    );
  }

  const providers = statuses || [];

  return (
    <div className="rounded-xl border border-border/50 bg-gradient-to-r from-muted/40 to-muted/20 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {providers.map((p) => (
            <ProviderChip key={p.provider} status={p} />
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5 text-xs"
          onClick={() => navigate('/profile?tab=llm')}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          API Credentials
        </Button>
      </div>
    </div>
  );
}

function ProviderChip({ status }: { status: ProviderStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'gap-1.5 px-3 py-1 text-xs font-medium transition-colors',
        status.connected
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'border-muted-foreground/20 bg-muted/40 text-muted-foreground',
      )}
    >
      {status.connected ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <XCircle className="h-3 w-3 opacity-50" />
      )}
      {status.label} {status.connected ? 'connected' : 'not connected'}
    </Badge>
  );
}
