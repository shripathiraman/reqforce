import { useState, useEffect, useRef, useCallback } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  FlaskConical,
  Loader2,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { requirementScoringService } from '@/services/requirement-scoring.service';
import { RequirementScoreBadge, RequirementScoreBar } from './RequirementScoreBadge';
import type { JiraTicket, RequirementEvaluation, RequirementScoreLabel } from '@/types/jira.types';

interface RequirementTabProps {
  ticket: JiraTicket;
  onTicketUpdated?: () => void;
}

const DIMENSION_META = [
  { key: 'title' as const, label: 'Title', max: 1 },
  { key: 'businessValue' as const, label: 'Business Value', max: 2 },
  { key: 'acceptanceCriteria' as const, label: 'Acceptance Criteria', max: 3 },
  { key: 'clarityConstraints' as const, label: 'Clarity & Constraints', max: 3 },
];

function ScoreSkeletonCard() {
  return (
    <div className="rounded-xl border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <Skeleton className="h-2 w-full rounded-full" />
      <div className="flex gap-2">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-7 w-36" />
      </div>
    </div>
  );
}

function DimensionRow({
  label,
  score,
  max,
  notes,
}: {
  label: string;
  score: number;
  max: number;
  notes: string;
}) {
  const pct = Math.round((score / max) * 100);
  const dotColor = pct === 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';
  const barColor = pct === 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 py-2 border-b last:border-b-0">
      <div className="flex items-center gap-2">
        <span className={cn('h-2 w-2 rounded-full flex-shrink-0', dotColor)} />
        <span className="text-xs font-medium text-foreground">{label}</span>
      </div>
      <span className="text-xs font-semibold text-foreground text-right">
        {score}/{max}
      </span>
      <div className="col-span-2 pl-4">
        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mb-1">
          <div className={cn('h-full rounded-full transition-all duration-500', barColor)} style={{ width: `${pct}%` }} />
        </div>
        {notes && <p className="text-[11px] text-muted-foreground leading-snug">{notes}</p>}
      </div>
    </div>
  );
}

export function RequirementTab({ ticket, onTicketUpdated }: RequirementTabProps) {
  const [evaluation, setEvaluation] = useState<RequirementEvaluation | null>(
    (ticket.requirementEvaluation as RequirementEvaluation) ?? null,
  );
  const [score, setScore] = useState<number | null>(ticket.requirementScore ?? null);
  const [scorePct, setScorePct] = useState<number | null>(ticket.requirementScorePct ?? null);
  const [scoreLabel, setScoreLabel] = useState<RequirementScoreLabel>(ticket.requirementScoreLabel ?? 'Unscored');
  const [scoredAt, setScoredAt] = useState<string | null>(ticket.requirementScoredAt ?? null);

  const [isScoring, setIsScoring] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isSimulated, setIsSimulated] = useState(false);
  const [proposalOpen, setProposalOpen] = useState(false);
  const [draftDescription, setDraftDescription] = useState(ticket.description ?? '');
  const [isDirty, setIsDirty] = useState(false);

  const descRef = useRef<HTMLTextAreaElement>(null);

  // Sync from prop when ticket changes
  useEffect(() => {
    setEvaluation((ticket.requirementEvaluation as RequirementEvaluation) ?? null);
    setScore(ticket.requirementScore ?? null);
    setScorePct(ticket.requirementScorePct ?? null);
    setScoreLabel(ticket.requirementScoreLabel ?? 'Unscored');
    setScoredAt(ticket.requirementScoredAt ?? null);
    setDraftDescription(ticket.description ?? '');
    setIsDirty(false);
    setIsSimulated(false);
  }, [ticket.id]);

  const handleRescore = useCallback(async () => {
    setIsScoring(true);
    setIsSimulated(false);
    try {
      const result = await requirementScoringService.scoreTicket(ticket.id);
      setScore(result.requirementScore);
      setScorePct(result.requirementScorePct);
      setScoreLabel(result.requirementScoreLabel);
      setScoredAt(result.requirementScoredAt);
      setEvaluation(result.requirementEvaluation);
      if (result.requirementEvaluation.autoGenerateTriggered) {
        toast.success(`${ticket.jiraKey} scored ${result.requirementScorePct}% — test cases queued automatically.`);
      } else {
        toast.success(`Scored ${result.requirementScorePct}% (${result.requirementScore}/9)`);
      }
      onTicketUpdated?.();
    } catch {
      toast.error('Scoring failed. Please try again.');
    } finally {
      setIsScoring(false);
    }
  }, [ticket.id, ticket.jiraKey, onTicketUpdated]);

  const handleSimulate = useCallback(async () => {
    setIsSimulating(true);
    try {
      const result = await requirementScoringService.simulateTicket(ticket.id, draftDescription);
      setScore(result.requirementScore);
      setScorePct(result.requirementScorePct);
      setScoreLabel(result.requirementScoreLabel);
      setScoredAt(result.requirementScoredAt);
      setEvaluation(result.requirementEvaluation);
      setIsSimulated(true);
      toast.success(`Simulated score: ${result.requirementScorePct}% — this is a preview only, not saved.`);
    } catch {
      toast.error('Simulation failed. Please try again.');
    } finally {
      setIsSimulating(false);
    }
  }, [ticket.id, draftDescription]);

  const handleUseProposal = () => {
    if (evaluation?.revisedStoryProposal) {
      setDraftDescription(evaluation.revisedStoryProposal);
      setIsDirty(true);
      setProposalOpen(false);
      descRef.current?.focus();
      toast.info('AI proposal loaded — review and click Simulate & Re-score to preview the new score.');
    }
  };

  const handleCopyAll = () => {
    if (!evaluation || evaluation.improvements.length === 0) return;
    const text = evaluation.improvements
      .map((item, idx) => `${idx + 1}. ${item}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    toast.success('All suggestions copied to clipboard');
  };

  const isBusy = isScoring || isSimulating;
  const isAutoReady = (scorePct ?? 0) >= 89;

  if (isScoring && !evaluation) {
    return (
      <div className="space-y-4 py-2">
        <ScoreSkeletonCard />
        <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
          <Loader2 className="h-4 w-4 animate-spin" />
          Analyzing requirement quality…
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 py-2">
      {/* ── Section 1: Score Overview ── */}
      <div className={cn('rounded-xl border p-4 space-y-3 transition-all', isBusy && 'opacity-60 pointer-events-none')}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground/70">Requirement Score</p>
            {isSimulated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 border border-violet-200 px-2 py-0.5 text-[10px] font-semibold text-violet-600 dark:bg-violet-950 dark:border-violet-800 dark:text-violet-400">
                <FlaskConical className="h-2.5 w-2.5" />
                Simulated
              </span>
            )}
          </div>
          <RequirementScoreBadge score={score} pct={scorePct} label={scoreLabel} />
        </div>

        <RequirementScoreBar
          score={score ?? 0}
          pct={scorePct ?? 0}
          label={scoreLabel}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleRescore}
            disabled={isBusy}
            className="h-7 text-xs px-3"
          >
            {isScoring ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
            {score === null ? 'Score' : 'Re-score'}
          </Button>

          <div className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
            isAutoReady && !isSimulated
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800'
              : 'bg-muted text-muted-foreground border-border',
          )}>
            {isAutoReady && !isSimulated ? <Zap className="h-3 w-3" /> : <Sparkles className="h-3 w-3 opacity-50" />}
            {isAutoReady && !isSimulated ? 'Auto-Generate: ON' : 'Auto-Generate: OFF (need ≥89%)'}
          </div>

          {scoredAt && !isSimulated && (
            <span className="text-[10px] text-muted-foreground ml-auto">
              Scored {new Date(scoredAt).toLocaleString()}
            </span>
          )}
        </div>

        {score === null && !isBusy && (
          <p className="text-xs text-muted-foreground/70 italic">
            This ticket has not been scored yet. Click Score to evaluate.
          </p>
        )}
      </div>

      {/* ── Section 2: Dimension Breakdown ── */}
      {evaluation && (
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70 mb-2">Score Breakdown</p>
          <div className="rounded-lg border divide-y overflow-hidden">
            {DIMENSION_META.map(({ key, label }) => {
              const dim = evaluation.breakdown[key];
              return (
                <DimensionRow
                  key={key}
                  label={label}
                  score={dim?.score ?? 0}
                  max={dim?.max ?? 1}
                  notes={dim?.notes ?? ''}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ── Section 3: Improvement Suggestions ── */}
      {evaluation && evaluation.improvements.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">Improvement Suggestions</p>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground hover:bg-muted"
              onClick={handleCopyAll}
            >
              <ClipboardCopy className="mr-1 h-3 w-3" />
              Copy all
            </Button>
          </div>
          <ul className="space-y-2.5 pl-1">
            {evaluation.improvements.map((item, idx) => (
              <li key={idx} className="flex gap-3 text-xs leading-relaxed text-muted-foreground/90">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-500/60 flex-shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Section 4: Revised Story Proposal ── */}
      {evaluation?.revisedStoryProposal && (
        <div className="rounded-lg border overflow-hidden">
          <button
            type="button"
            onClick={() => setProposalOpen(!proposalOpen)}
            className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
          >
            {proposalOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <Sparkles className="h-3.5 w-3.5 text-violet-500" />
            <span>AI-Revised Story Proposal</span>
            <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 font-normal">AI suggestion</Badge>
          </button>
          {proposalOpen && (
            <div className="border-t">
              <pre className="px-3 py-3 text-xs text-muted-foreground whitespace-pre-wrap font-mono leading-relaxed bg-muted/30">
                {evaluation.revisedStoryProposal}
              </pre>
              <div className="flex items-center gap-2 px-3 py-2 border-t bg-background">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(evaluation.revisedStoryProposal);
                    toast.success('Copied');
                  }}
                >
                  <ClipboardCopy className="mr-1.5 h-3 w-3" /> Copy
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={handleUseProposal}
                >
                  <CheckCircle2 className="mr-1.5 h-3 w-3 text-emerald-500" /> Use this version
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Section 5: Simulate Description ── */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-3.5 w-3.5 text-violet-500" />
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
            Simulate Description
          </p>
        </div>
        <p className="text-[11px] text-muted-foreground/70">
          Draft an improved description and preview the projected score — nothing is saved to the ticket.
        </p>
        <textarea
          ref={descRef}
          value={draftDescription}
          onChange={(e) => {
            setDraftDescription(e.target.value);
            setIsDirty(e.target.value !== ticket.description);
            if (isSimulated) setIsSimulated(false);
          }}
          rows={6}
          className="w-full rounded-md border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none font-mono"
          placeholder="Draft an improved description here, then click Simulate & Re-score to preview the projected score…"
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleSimulate}
            disabled={isBusy || !isDirty}
            className="h-8 text-xs"
          >
            {isSimulating ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
            )}
            Simulate & Re-score
          </Button>
          {isDirty && (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() => {
                setDraftDescription(ticket.description ?? '');
                setIsDirty(false);
                setIsSimulated(false);
              }}
            >
              Reset
            </Button>
          )}
          {!isDirty && !isBusy && (
            <span className="text-[10px] text-muted-foreground">
              Edit the draft above to enable simulation.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
