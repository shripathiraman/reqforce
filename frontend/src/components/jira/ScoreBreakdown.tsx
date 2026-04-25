import { useState } from 'react';
import { cn } from '../../utils/cn';
import type { RequirementEvaluation } from '../../types/jira.types';

interface ScoreBreakdownProps {
  evaluation: RequirementEvaluation;
  scorePct: number;
}

const DIMENSION_LABELS: Record<string, string> = {
  title: 'Title',
  businessValue: 'Business Value',
  acceptanceCriteria: 'Acceptance Criteria',
  clarityConstraints: 'Clarity & Constraints',
};

function CircularScore({ pct }: { pct: number }) {
  const colour = pct >= 80 ? '#22c55e' : pct >= 60 ? '#f59e0b' : '#ef4444';
  const r = 36;
  const circumference = 2 * Math.PI * r;
  const dash = (pct / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="88" height="88" viewBox="0 0 88 88">
        <circle cx="44" cy="44" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-muted" />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke={colour}
          strokeWidth="8"
          strokeDasharray={`${dash} ${circumference - dash}`}
          strokeDashoffset={circumference / 4}
          strokeLinecap="round"
        />
        <text x="44" y="49" textAnchor="middle" fontSize="16" fontWeight="600" fill={colour}>
          {pct}%
        </text>
      </svg>
      <span
        className={cn(
          'text-xs font-medium',
          pct >= 80 ? 'text-green-600' : pct >= 60 ? 'text-amber-600' : 'text-red-500',
        )}
      >
        {pct >= 80 ? 'Auto-Generate Ready' : pct >= 60 ? 'Needs Improvement' : 'Poor'}
      </span>
    </div>
  );
}

export function ScoreBreakdown({ evaluation, scorePct }: ScoreBreakdownProps) {
  const [proposalOpen, setProposalOpen] = useState(false);
  const { breakdown, improvements, revisedStoryProposal } = evaluation;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-6">
        <CircularScore pct={scorePct} />
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">
            Score: <span className="font-semibold text-foreground">{evaluation.totalScore}/9</span>
          </p>
        </div>
      </div>

      {/* Dimension table */}
      <div className="rounded-md border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50">
              <th className="px-3 py-2 text-left font-medium text-muted-foreground">Dimension</th>
              <th className="px-3 py-2 text-center font-medium text-muted-foreground">Score</th>
              <th className="px-3 py-2 text-left font-medium text-muted-foreground">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {Object.entries(breakdown).map(([key, dim]) => (
              <tr key={key}>
                <td className="px-3 py-2 text-foreground">{DIMENSION_LABELS[key] ?? key}</td>
                <td className="px-3 py-2 text-center font-mono text-foreground">
                  {dim.score}/{dim.max}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{dim.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Improvements */}
      {improvements.length > 0 && (
        <div>
          <p className="text-sm font-medium mb-1.5">Suggested Improvements</p>
          <ul className="space-y-1">
            {improvements.map((imp, i) => (
              <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-[10px] font-bold dark:bg-amber-900/40">
                  {i + 1}
                </span>
                {imp}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Revised story proposal */}
      {revisedStoryProposal && (
        <div>
          <button
            className="text-sm font-medium text-primary hover:underline flex items-center gap-1"
            onClick={() => setProposalOpen(v => !v)}
          >
            {proposalOpen ? '▾' : '▸'} Revised Story Proposal
          </button>
          {proposalOpen && (
            <pre className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 text-xs text-foreground">
              {revisedStoryProposal}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
