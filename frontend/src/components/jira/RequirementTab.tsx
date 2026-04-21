import { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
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
import { jiraService } from '@/services/jira.service';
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
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [proposalOpen, setProposalOpen] = useState(false);
  const [selectedImprovements, setSelectedImprovements] = useState<Set<number>>(new Set());
  const [editedDescription, setEditedDescription] = useState(ticket.description ?? '');
  const [isDirty, setIsDirty] = useState(false);

  const descRef = useRef<HTMLTextAreaElement>(null);

  // Sync from prop when ticket changes
  useEffect(() => {
    setEvaluation((ticket.requirementEvaluation as RequirementEvaluation) ?? null);
    setScore(ticket.requirementScore ?? null);
    setScorePct(ticket.requirementScorePct ?? null);
    setScoreLabel(ticket.requirementScoreLabel ?? 'Unscored');
    setScoredAt(ticket.requirementScoredAt ?? null);
    setEditedDescription(ticket.description ?? '');
    setIsDirty(false);
  }, [ticket.id]);

  const handleRescore = useCallback(async () => {
    setIsScoring(true);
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

  const handleSaveAndRescore = useCallback(async () => {
    setIsSavingEdit(true);
    try {
      await jiraService.updateTicketDescription(ticket.id, editedDescription);
      setIsDirty(false);
    } catch {
      // If save fails, still rescore with current server-side content
    } finally {
      setIsSavingEdit(false);
    }
    await handleRescore();
  }, [ticket.id, editedDescription, handleRescore]);

  const handleUseProposal = () => {
    if (evaluation?.revisedStoryProposal) {
      setEditedDescription(evaluation.revisedStoryProposal);
      setIsDirty(true);
      setProposalOpen(false);
      descRef.current?.focus();
      toast.info('Revised story loaded into edit area — review and click Save & Re-score.');
    }
  };

  const handleCopySelected = () => {
    if (selectedImprovements.size === 0 || !evaluation) return;
    const text = Array.from(selectedImprovements)
      .map((i) => `${i + 1}. ${evaluation.improvements[i]}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  const toggleImprovement = (index: number) => {
    setSelectedImprovements((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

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
      <div className={cn('rounded-xl border p-4 space-y-3 transition-all', isScoring && 'opacity-60 pointer-events-none')}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground/70">Requirement Score</p>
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
            disabled={isScoring}
            className="h-7 text-xs px-3"
          >
            {isScoring ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
            Re-score
          </Button>

          <div className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
            isAutoReady
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800'
              : 'bg-muted text-muted-foreground border-border',
          )}>
            {isAutoReady ? <Zap className="h-3 w-3" /> : <Sparkles className="h-3 w-3 opacity-50" />}
            {isAutoReady ? 'Auto-Generate: ON' : 'Auto-Generate: OFF (need ≥89%)'}
          </div>

          {scoredAt && (
            <span className="text-[10px] text-muted-foreground ml-auto">
              Scored {new Date(scoredAt).toLocaleString()}
            </span>
          )}
        </div>

        {score === null && !isScoring && (
          <p className="text-xs text-muted-foreground/70 italic">
            This ticket has not been scored yet. Click Re-score to evaluate.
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
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">Improvement Suggestions</p>
            {selectedImprovements.size > 0 && (
              <Button size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={handleCopySelected}>
                <ClipboardCopy className="mr-1 h-3 w-3" />
                Copy {selectedImprovements.size} selected
              </Button>
            )}
          </div>
          <div className="space-y-1.5">
            {evaluation.improvements.map((item, idx) => (
              <label
                key={idx}
                className={cn(
                  'flex items-start gap-2.5 rounded-md border px-3 py-2 cursor-pointer transition-colors',
                  selectedImprovements.has(idx)
                    ? 'bg-amber-50 border-amber-200 dark:bg-amber-950 dark:border-amber-800'
                    : 'hover:bg-muted/50',
                )}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 accent-amber-500"
                  checked={selectedImprovements.has(idx)}
                  onChange={() => toggleImprovement(idx)}
                />
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0 text-amber-500" />
                  <p className="text-xs text-foreground leading-snug">{item}</p>
                </div>
              </label>
            ))}
          </div>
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

      {/* ── Section 5: Inline Edit & Re-score ── */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
          Edit Description (in-app, before re-scoring)
        </p>
        <textarea
          ref={descRef}
          value={editedDescription}
          onChange={(e) => {
            setEditedDescription(e.target.value);
            setIsDirty(e.target.value !== ticket.description);
          }}
          rows={6}
          className="w-full rounded-md border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none font-mono"
          placeholder="Edit the description or acceptance criteria here, then click Save & Re-score…"
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleSaveAndRescore}
            disabled={isScoring || isSavingEdit}
            className="h-8 text-xs"
          >
            {isScoring || isSavingEdit ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            )}
            Save & Re-score
          </Button>
          {isDirty && (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() => {
                setEditedDescription(ticket.description ?? '');
                setIsDirty(false);
              }}
            >
              Discard changes
            </Button>
          )}
          {!isDirty && !isScoring && (
            <span className="text-[10px] text-muted-foreground">
              Edit the description above to re-score with updated content.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
