import { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  FlaskConical,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Zap,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { getErrorMessage } from '@/utils/http';
import { useScoreOutdated } from '@/hooks/useScoreOutdated';
import { useQualityRules } from '@/hooks/useQualityRules';
import { useAuth } from '@/providers/AuthProvider';
import { requirementScoringService } from '@/services/requirement-scoring.service';
import { CheckResults } from './CheckResults';
import { GherkinText } from '@/components/shared/AcceptanceCriteria';
import { parseADFToText } from '@/utils/parse-adf';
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

// By the reasons in the order that the API gives them
const OUTDATED: Record<string, string> = {
  rules: 'the quality rules have changed',
  ticket: 'the ticket has changed',
  'rules,ticket': 'the quality rules and the ticket have changed',
};

function ScoreRing({ pct, label }: { pct: number; label: RequirementScoreLabel }) {
  const r = 26;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(pct, 100) / 100) * circ;
  const strokeColor =
    label === 'Ready' ? '#10b981'
    : label === 'Needs a person' ? '#f59e0b'
    : label === 'Too low' ? '#ef4444'
    : '#94a3b8';

  return (
    <svg width="72" height="72" viewBox="0 0 72 72" className="shrink-0" style={{ transform: 'rotate(-90deg)' }}>
      <circle cx="36" cy="36" r={r} fill="none" strokeWidth="6" stroke="currentColor" className="text-muted" />
      <circle
        cx="36" cy="36" r={r}
        fill="none"
        strokeWidth="6"
        stroke={strokeColor}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.6s ease' }}
      />
    </svg>
  );
}

function ScoreSkeletonCard() {
  return (
    <div className="rounded-xl border p-4 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-7 w-7 rounded-md" />
      </div>
      <div className="flex items-center gap-4">
        <Skeleton className="h-[72px] w-[72px] rounded-full shrink-0" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <Skeleton className="h-9 w-full rounded-lg" />
    </div>
  );
}

function DimensionCard({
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
  const pct = max > 0 ? Math.round((score / max) * 100) : 0;
  const variant =
    pct === 100
      ? {
          strip: 'bg-emerald-500',
          bar: 'bg-emerald-500',
          pill: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800',
        }
      : pct >= 50
        ? {
            strip: 'bg-amber-500',
            bar: 'bg-amber-500',
            pill: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-800',
          }
        : {
            strip: 'bg-red-500',
            bar: 'bg-red-500',
            pill: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800',
          };

  return (
    <div className="flex border-b last:border-b-0">
      <div className={cn('w-1 shrink-0 self-stretch', variant.strip)} />
      <div className="flex-1 min-w-0 px-3 py-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-semibold text-foreground">{label}</span>
          <span className={cn('shrink-0 inline-flex items-center rounded-full border px-1.5 py-0 text-[11px] font-bold leading-4', variant.pill)}>
            {score}/{max}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mb-1.5">
          <div
            className={cn('h-full rounded-full transition-all duration-500', variant.bar)}
            style={{ width: `${pct}%` }}
          />
        </div>
        {notes && <p className="text-[11px] leading-relaxed text-muted-foreground">{notes}</p>}
      </div>
    </div>
  );
}

export function RequirementTab({ ticket, onTicketUpdated }: RequirementTabProps) {
  const { user } = useAuth();
  const { reasons: outdated, setScored } = useScoreOutdated(ticket.id);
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
  const [draftDescription, setDraftDescription] = useState(parseADFToText(ticket.description));
  const [isDirty, setIsDirty] = useState(false);

  // Real (committed) score kept separately so simulate can show a delta
  const realScoreRef = useRef<{ score: number | null; pct: number | null }>({
    score: ticket.requirementScore ?? null,
    pct: ticket.requirementScorePct ?? null,
  });
  const [scoreDelta, setScoreDelta] = useState<number | null>(null);

  const descRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setEvaluation((ticket.requirementEvaluation as RequirementEvaluation) ?? null);
    setScore(ticket.requirementScore ?? null);
    setScorePct(ticket.requirementScorePct ?? null);
    setScoreLabel(ticket.requirementScoreLabel ?? 'Unscored');
    setScoredAt(ticket.requirementScoredAt ?? null);
    setDraftDescription(parseADFToText(ticket.description));
    setIsDirty(false);
    setIsSimulated(false);
    setScoreDelta(null);
    realScoreRef.current = { score: ticket.requirementScore ?? null, pct: ticket.requirementScorePct ?? null };
  }, [ticket.id]);

  const handleRescore = useCallback(async () => {
    setIsScoring(true);
    setIsSimulated(false);
    setScoreDelta(null);
    try {
      const result = await requirementScoringService.scoreTicket(ticket.id);
      setScored(result);
      setScore(result.requirementScore);
      setScorePct(result.requirementScorePct);
      setScoreLabel(result.requirementScoreLabel);
      setScoredAt(result.requirementScoredAt);
      setEvaluation(result.requirementEvaluation);
      realScoreRef.current = { score: result.requirementScore, pct: result.requirementScorePct };
      if (result.requirementEvaluation.autoGenerateTriggered) {
        toast.success(`${ticket.jiraKey} scored ${result.requirementScorePct}% — test cases queued automatically.`);
      } else {
        toast.success(`Scored ${result.requirementScorePct}% (${result.requirementScore}/9)`);
      }
      onTicketUpdated?.();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Scoring failed. Please try again.'));
    } finally {
      setIsScoring(false);
    }
  }, [ticket.id, ticket.jiraKey, onTicketUpdated, setScored]);

  const handleSimulate = useCallback(async () => {
    setIsSimulating(true);
    try {
      const result = await requirementScoringService.simulateTicket(ticket.id, draftDescription);
      const delta = realScoreRef.current.score !== null
        ? result.requirementScore - realScoreRef.current.score
        : null;
      setScore(result.requirementScore);
      setScorePct(result.requirementScorePct);
      setScoreLabel(result.requirementScoreLabel);
      setScoredAt(result.requirementScoredAt);
      setEvaluation(result.requirementEvaluation);
      setIsSimulated(true);
      setScoreDelta(delta);
      const deltaStr = delta !== null && delta !== 0
        ? ` (${delta > 0 ? '+' : ''}${delta} vs current)`
        : '';
      toast.success(`Simulated score: ${result.requirementScorePct}%${deltaStr} — preview only, not saved.`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Simulation failed. Please try again.'));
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
      toast.info('AI proposal loaded — review and click Simulate & Re-score to preview.');
    }
  };

  const handleCopyAll = () => {
    if (!evaluation || evaluation.improvements.length === 0) return;
    const text = evaluation.improvements.map((item, idx) => `${idx + 1}. ${item}`).join('\n');
    navigator.clipboard.writeText(text);
    toast.success('All suggestions copied');
  };

  const isBusy = isScoring || isSimulating;
  // A missed must-have goes to a person, whatever the score
  const needsPerson = evaluation?.hitlRequired ?? false;
  const limits = useQualityRules().data?.limits;
  const isAutoReady = !!limits && (score ?? 0) >= limits.readyFrom && !needsPerson;

  const labelColorClass =
    scoreLabel === 'Ready'
      ? 'text-emerald-600 dark:text-emerald-400'
      : scoreLabel === 'Needs a person'
        ? 'text-amber-600 dark:text-amber-400'
        : scoreLabel === 'Too low'
          ? 'text-red-600 dark:text-red-400'
          : 'text-muted-foreground';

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
      {/* ── Section 1: Score Card ── */}
      <div className={cn('rounded-xl border p-4 space-y-4 transition-all', isBusy && 'opacity-60 pointer-events-none')}>
        {/* Header row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground/70">Requirement Score</p>
            {isSimulated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 border border-violet-200 px-2 py-0.5 text-[10px] font-semibold text-violet-600 dark:bg-violet-950 dark:border-violet-800 dark:text-violet-400">
                <FlaskConical className="h-2.5 w-2.5" />
                Simulated
              </span>
            )}
            {evaluation?.hitlRequired && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:border-amber-700 dark:text-amber-400 cursor-help"
                title={evaluation.hitlReason ?? 'The AI was not sure enough about this score'}
              >
                <AlertTriangle className="h-2.5 w-2.5" />
                Needs a person
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* A trace is a technical record, and Langfuse has its own sign-in */}
            {user?.role === 'admin' && evaluation?.langfuseTraceUrl && (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 text-[10px] px-2 text-muted-foreground hover:text-foreground"
              >
                <a href={evaluation.langfuseTraceUrl} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" className="mr-1 h-3 w-3" />
                  View Trace
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={handleRescore}
              disabled={isBusy}
              title={score === null ? 'Score' : 'Re-score'}
            >
              {isScoring
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                : <RefreshCw className="h-3.5 w-3.5" />
              }
            </Button>
          </div>
        </div>

        {/* Ring + score text */}
        <div className="flex items-center gap-4">
          <div className="relative flex shrink-0 items-center justify-center">
            <ScoreRing pct={scorePct ?? 0} label={scoreLabel} />
            <span className="absolute text-sm font-bold text-foreground" style={{ transform: 'rotate(0deg)' }}>
              {scorePct != null ? `${scorePct}%` : '—'}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            {score !== null ? (
              <>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-4xl font-bold leading-none text-foreground">{score}</span>
                  <span className="text-base font-medium text-muted-foreground">/ 9</span>
                  {/* Score delta pill — shown only during simulation */}
                  {isSimulated && scoreDelta !== null && scoreDelta !== 0 && (
                    <span className={cn(
                      'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold border',
                      scoreDelta > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800'
                        : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800',
                    )}>
                      {scoreDelta > 0
                        ? <TrendingUp className="h-3 w-3" />
                        : <TrendingDown className="h-3 w-3" />
                      }
                      {scoreDelta > 0 ? '+' : ''}{scoreDelta}
                    </span>
                  )}
                  {isSimulated && scoreDelta === 0 && (
                    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold border bg-muted text-muted-foreground border-border">
                      No change
                    </span>
                  )}
                </div>
                <p className={cn('mt-1 text-sm font-semibold', labelColorClass)}>{scoreLabel}</p>
                {scoredAt && !isSimulated && (
                  <p className="mt-1 text-[10px] text-muted-foreground/60">
                    Scored {new Date(scoredAt).toLocaleString()}
                  </p>
                )}
                {isSimulated && realScoreRef.current.score !== null && (
                  <p className="mt-1 text-[10px] text-muted-foreground/60">
                    Current real score: {realScoreRef.current.score}/9
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-muted-foreground">Not yet scored</p>
                <p className="text-xs text-muted-foreground/60">
                  Click the refresh icon above to evaluate this ticket.
                </p>
              </div>
            )}
          </div>
        </div>

        {outdated.length > 0 && score !== null && !isSimulated && (
          <div
            role="status"
            aria-label="Score out of date"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              This score is out of date: {OUTDATED[outdated.join()]} since it was given.
            </span>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleRescore} disabled={isBusy}>
              Score again
            </Button>
          </div>
        )}

        {/* Auto-generate status banner */}
        {(limits || needsPerson) && <div className={cn(
          'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium',
          isAutoReady && !isSimulated
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800'
            : 'bg-muted/50 text-muted-foreground border-border',
        )}>
          {isAutoReady && !isSimulated
            ? <Zap className="h-3.5 w-3.5 shrink-0" />
            : <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-40" />
          }
          <span>
            {isAutoReady && !isSimulated
              ? 'Test cases are written automatically for this score.'
              : needsPerson
              ? 'A person reviews this ticket first. No test cases are written until then.'
              : `Test cases are written automatically from a score of ${limits?.readyFrom}.`}
          </span>
        </div>}
      </div>

      {/* ── Section 2: Checks, or the breakdown of an older score ── */}
      {evaluation?.checks && <CheckResults checks={evaluation.checks} />}
      {evaluation && !evaluation.checks && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70 mb-2">Score Breakdown</p>
          <div className="rounded-lg border overflow-hidden">
            {DIMENSION_META.map(({ key, label }) => {
              const dim = evaluation.breakdown[key];
              return (
                <DimensionCard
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

      {/* ── Section 2b: Hybrid Scoring Detail ── */}
      {evaluation && evaluation.rulesScore !== undefined && (
        <section aria-labelledby="score-made" className="rounded-lg border overflow-hidden">
          <div className="px-3 py-2 bg-muted/30 border-b">
            <h3 id="score-made" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">How the score was made</h3>
          </div>
          <div className="divide-y">
            {evaluation.ruleSet && (
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-xs text-muted-foreground">Rules used</span>
                <span className="text-xs font-semibold text-right">{evaluation.ruleSet}</span>
              </div>
            )}
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-muted-foreground">Score from the checks</span>
              <span className="text-xs font-semibold tabular-nums">{evaluation.rulesScore}/9</span>
            </div>
            {evaluation.llmAdjustment !== undefined && (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-muted-foreground">Adjustment by the AI</span>
                <span className={cn(
                  'text-xs font-semibold tabular-nums',
                  evaluation.llmAdjustment > 0 ? 'text-emerald-600 dark:text-emerald-400'
                  : evaluation.llmAdjustment < 0 ? 'text-red-600 dark:text-red-400'
                  : 'text-muted-foreground',
                )}>
                  {evaluation.llmAdjustment > 0 ? '+' : ''}{evaluation.llmAdjustment}
                </span>
              </div>
            )}
            {evaluation.llmAnalysis && (
              <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                <span className="font-semibold">Why the AI says so: </span>
                <span>{evaluation.llmAnalysis}</span>
              </p>
            )}
            {evaluation.confidence !== undefined && (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-muted-foreground">Confidence of the AI</span>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${evaluation.confidence}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums">
                    {evaluation.confidence}%
                  </span>
                </div>
              </div>
            )}
            {evaluation.hitlRequired && evaluation.hitlReason && (
              <div className="flex items-start gap-2 px-3 py-2 bg-amber-50/50 dark:bg-amber-950/20">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">{evaluation.hitlReason}</p>
              </div>
            )}
            {limits && (
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-xs text-muted-foreground">Limits today</span>
                <span className="text-xs font-semibold text-right">
                  Rejected up to {limits.rejectedUpTo}, test cases from {limits.readyFrom}
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Section 3: Improvement Suggestions ── */}
      {evaluation && evaluation.improvements.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
              Improvement Suggestions
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground"
              onClick={handleCopyAll}
            >
              <ClipboardCopy className="mr-1 h-3 w-3" />
              Copy all
            </Button>
          </div>
          <ul className="space-y-1.5">
            {evaluation.improvements.map((item, idx) => (
              <li
                key={idx}
                className="group flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs leading-relaxed text-muted-foreground hover:bg-muted/40 transition-colors"
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[9px] font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-400">
                  {idx + 1}
                </span>
                <span className="flex-1">{item}</span>
                <button
                  type="button"
                  onClick={() => { navigator.clipboard.writeText(item); toast.success('Copied'); }}
                  className="shrink-0 rounded p-1 opacity-0 transition-opacity hover:bg-muted group-hover:opacity-100"
                  title="Copy suggestion"
                >
                  <ClipboardCopy className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Section 4: AI Story Proposal ── */}
      {evaluation?.revisedStoryProposal && (
        <div className="rounded-lg border overflow-hidden">
          <button
            type="button"
            onClick={() => setProposalOpen(!proposalOpen)}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
          >
            {proposalOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <Sparkles className="h-3.5 w-3.5 text-violet-500" />
            <span>AI-Revised Story Proposal</span>
            <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 font-normal">AI suggestion</Badge>
          </button>
          {proposalOpen && (
            <div className="border-t">
              <div className="max-h-48 overflow-y-auto px-3 py-3 bg-muted/20 text-xs leading-relaxed">
                <GherkinText text={parseADFToText(evaluation.revisedStoryProposal)} />
              </div>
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
                  variant="default"
                  className="h-7 text-xs"
                  onClick={handleUseProposal}
                >
                  <CheckCircle2 className="mr-1.5 h-3 w-3" /> Use this version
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
            {isSimulating
              ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              : <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
            }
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
                setScoreDelta(null);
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
