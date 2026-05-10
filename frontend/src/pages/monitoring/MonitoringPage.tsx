import { ExternalLink, Activity, Copy, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { PageContainer } from '@/components/shared/PageContainer';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

const LANGFUSE_URL   = import.meta.env.VITE_LANGFUSE_URL     || 'http://localhost:3001';
const LANGFUSE_EMAIL = import.meta.env.VITE_LANGFUSE_EMAIL   || 'admin@reqforge.local';
const LANGFUSE_PASS  = import.meta.env.VITE_LANGFUSE_PASSWORD || 'ReqForgeAdmin2026!';

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/30 px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-0.5 truncate font-mono text-sm text-foreground">{value}</p>
      </div>
      <button
        onClick={handleCopy}
        className="shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        aria-label={`Copy ${label}`}
      >
        {copied
          ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

export function MonitoringPage() {
  function openLangfuse() {
    window.open(LANGFUSE_URL, '_blank', 'noopener,noreferrer');
    toast.info('Langfuse opening — use the credentials below to log in');
  }

  return (
    <PageContainer
      title="Monitoring"
      description="LLM traces, performance and observability powered by Langfuse"
    >
      <div className="max-w-xl space-y-4">
        {/* Open button */}
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500">
                <Activity className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="font-semibold text-foreground">Langfuse Dashboard</p>
                <p className="text-xs text-muted-foreground">{LANGFUSE_URL}</p>
              </div>
            </div>

            <Button onClick={openLangfuse} className="w-full gap-2 mb-3">
              <ExternalLink className="h-4 w-4" />
              Open Langfuse
            </Button>
            
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="w-full gap-2 text-xs"
                onClick={() => window.open(`${LANGFUSE_URL}/project/proj-reqforge/generations`, '_blank')}
              >
                View Generations
              </Button>
              <Button
                variant="secondary"
                className="w-full gap-2 text-xs"
                onClick={() => window.open(`${LANGFUSE_URL}/project/proj-reqforge/scores`, '_blank')}
              >
                View Scores
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Credentials */}
        <Card>
          <CardContent className="pt-5 pb-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Login Credentials
            </p>
            <CopyRow label="Email" value={LANGFUSE_EMAIL} />
            <CopyRow label="Password" value={LANGFUSE_PASS} />
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
