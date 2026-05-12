import { useState } from 'react';
import { PlayCircle, Loader2, CheckCircle2, XCircle, Minus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useJiraProjects } from '@/hooks/useJira';
import { useTestScoringConfig } from '@/hooks/useScoringConfig';
import type { ScoringTemplate, ConfigTestResult } from '@/types/scoring-config.types';
import { cn } from '@/utils/cn';

interface Props {
  templates: ScoringTemplate[];
}

export function TestConsoleTab({ templates }: Props) {
  const { data: projectsData } = useJiraProjects();
  const projects = Array.isArray(projectsData) ? projectsData : [];

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [limit, setLimit] = useState(5);

  const testMutation = useTestScoringConfig(selectedProjectId);
  const [results, setResults] = useState<ConfigTestResult[] | null>(null);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId);

  const handleRun = () => {
    if (!selectedProjectId) {
      toast.error('Select a project first');
      return;
    }
    if (!selectedTemplate) {
      toast.error('Select a template to test');
      return;
    }

    testMutation.mutate(
      { proposedRules: selectedTemplate.rules, limit },
      {
        onSuccess: (data) => {
          setResults(data);
          toast.success(`Dry-run complete: ${data.length} tickets evaluated`);
        },
        onError: () => toast.error('Test run failed'),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
        <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          Dry-Run Configuration
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label>Project</Label>
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Select a project..." />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.projectName} ({p.projectKey})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Template to Test</Label>
            <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Select a template..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Sample Size</Label>
            <Select value={String(limit)} onValueChange={(v) => setLimit(Number(v))}>
              <SelectTrigger className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[5, 10, 20, 50].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} tickets
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedTemplate && (
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="text-xs text-muted-foreground font-medium">
              Testing {selectedTemplate.rules.filter((r) => r.enabled).length} active rules,
              max {selectedTemplate.rules.filter((r) => r.enabled).reduce((s, r) => s + r.points, 0)} pts
            </span>
          </div>
        )}

        <Button
          onClick={handleRun}
          disabled={testMutation.isPending || !selectedProjectId || !selectedTemplateId}
          className="font-semibold bg-violet-600 hover:bg-violet-700 text-white h-9"
        >
          {testMutation.isPending ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <PlayCircle className="w-4 h-4 mr-2" />
          )}
          Run Dry-Run
        </Button>
      </div>

      {results && <TestResultsTable results={results} />}
    </div>
  );
}

function TestResultsTable({ results }: { results: ConfigTestResult[] }) {
  const improved = results.filter((r) => (r.delta ?? 0) > 0).length;
  const degraded = results.filter((r) => (r.delta ?? 0) < 0).length;
  const unchanged = results.filter((r) => r.delta === 0 || r.delta === null).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mr-2">
          Results
        </h2>
        <Badge variant="outline" className="text-xs font-semibold border-emerald-300 text-emerald-600">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          {improved} improved
        </Badge>
        <Badge variant="outline" className="text-xs font-semibold border-red-300 text-red-500">
          <XCircle className="w-3 h-3 mr-1" />
          {degraded} degraded
        </Badge>
        <Badge variant="outline" className="text-xs font-semibold">
          <Minus className="w-3 h-3 mr-1" />
          {unchanged} unchanged
        </Badge>
      </div>

      <div className="rounded-2xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Ticket
              </th>
              <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Current
              </th>
              <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Proposed
              </th>
              <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Delta
              </th>
              <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Fired Rules
              </th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => {
              const delta = r.delta ?? 0;
              return (
                <tr
                  key={r.ticketKey}
                  className={cn('border-b border-border last:border-0', i % 2 === 0 ? 'bg-background' : 'bg-muted/10')}
                >
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono font-bold text-xs text-foreground">{r.ticketKey}</span>
                      <span className="text-xs text-muted-foreground line-clamp-1">{r.summary}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-muted-foreground">
                      {r.currentScore ?? '–'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-bold text-foreground">{r.proposedScore}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'font-mono text-xs font-bold',
                        delta > 0 && 'text-emerald-600',
                        delta < 0 && 'text-red-500',
                        delta === 0 && 'text-muted-foreground',
                      )}
                    >
                      {delta > 0 ? `+${delta}` : delta === 0 ? '±0' : delta}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {r.firedRules.length === 0 ? (
                        <span className="text-xs text-muted-foreground italic">none</span>
                      ) : (
                        r.firedRules.map((rule) => (
                          <Badge key={rule} variant="secondary" className="text-[10px] px-1.5 py-0">
                            {rule}
                          </Badge>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
