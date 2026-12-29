import { useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useJiraPromptPreview } from '@/hooks/useJira';
import type { FieldAssignment } from '@/types/jira.types';
import { cn } from '@/utils/cn';
import { SectionHeading } from './SectionHeading';

interface PromptPreviewTabProps {
  projectKey: string;
  /** The assignments in the form, including unsaved changes */
  assignments: FieldAssignment[];
  nameFor: (fieldId: string) => string;
}

export function PromptPreviewTab({ projectKey, assignments, nameFor }: PromptPreviewTabProps) {
  const [copied, setCopied] = useState(false);
  const [systemPromptOpen, setSystemPromptOpen] = useState(false);
  const { data: previewData, isLoading: previewLoading, isError: previewError, refetch: refetchPreview } =
    useJiraPromptPreview(projectKey, assignments, true);

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Shows the XML prepared for the LLM, built from a real sample ticket and your <strong>current</strong> field assignments (including unsaved changes).
          </p>
          {previewData?.sampleTicketKey
            ? <p className="text-[11px] text-muted-foreground">Sample ticket: <span className="font-mono font-semibold text-foreground">{previewData.sampleTicketKey}</span></p>
            : previewData && <p className="text-[11px] text-amber-600 dark:text-amber-400">No tickets found in Jira — showing a synthetic sample structure.</p>
          }
        </div>
        <Button variant="outline" size="sm" onClick={() => refetchPreview()} disabled={previewLoading} className="text-xs h-7 px-2.5 flex-shrink-0">
          <RefreshCw className={cn('w-3 h-3 mr-1.5', previewLoading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* Loading */}
      {previewLoading && (
        <div className="h-40 flex items-center justify-center text-muted-foreground text-xs border border-dashed border-border rounded-lg gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Fetching sample ticket from Jira…
        </div>
      )}

      {/* Error */}
      {previewError && !previewLoading && (
        <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          Failed to load preview. Ensure Jira credentials are configured in Settings and this project has tickets.
        </div>
      )}

      {/* No fields configured */}
      {!previewLoading && !previewError && previewData && assignments.length === 0 && (
        <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs">
          No field assignments configured. All known fields will be sent as primary by default. Go to <strong>Sync Rules → Field Extraction</strong> to assign roles.
        </div>
      )}

      {previewData && !previewLoading && (
        <div className="space-y-4">

          {/* ── Field Breakdown ── */}
          {assignments.length > 0 && (
            <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2.5">
              <SectionHeading>How your fields map to the XML</SectionHeading>

              {/* Summary always-at-root note */}
              {assignments.some((f) => f.id === 'summary') && (
                <p className="text-[11px] text-muted-foreground italic -mt-1">
                  Note: <strong>Summary</strong> is always emitted at the ticket root level — its role assignment has no effect on the XML position.
                </p>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs">
                {/* Primary */}
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 uppercase tracking-wider">Primary</span>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {previewData.fieldBreakdown.primary.length === 0
                      ? <span className="text-muted-foreground italic text-[11px]">none</span>
                      : previewData.fieldBreakdown.primary.map((id) => (
                        <span key={id} className={cn('px-1.5 py-0.5 rounded text-[10px] font-medium border',
                          previewData.emptyFields.includes(id)
                            ? 'bg-muted text-muted-foreground border-border line-through'
                            : 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20'
                        )}>
                          {nameFor(id)}{previewData.emptyFields.includes(id) ? ' (empty)' : ''}
                        </span>
                      ))
                    }
                  </div>
                </div>

                {/* Context */}
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30 uppercase tracking-wider">Context</span>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {previewData.fieldBreakdown.context.length === 0
                      ? <span className="text-muted-foreground italic text-[11px]">none</span>
                      : previewData.fieldBreakdown.context.map((id) => (
                        <span key={id} className={cn('px-1.5 py-0.5 rounded text-[10px] font-medium border',
                          previewData.emptyFields.includes(id)
                            ? 'bg-muted text-muted-foreground border-border line-through'
                            : 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20'
                        )}>
                          {nameFor(id)}{previewData.emptyFields.includes(id) ? ' (empty)' : ''}
                        </span>
                      ))
                    }
                  </div>
                </div>

                {/* Excluded */}
                {previewData.fieldBreakdown.excluded.length > 0 && (
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground border border-border uppercase tracking-wider">Excluded</span>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {previewData.fieldBreakdown.excluded.map((id) => (
                        <span key={id} className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border">{nameFor(id)}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Empty fields warning */}
              {previewData.emptyFields.length > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 pt-1 border-t border-border mt-1">
                  Fields with strikethrough had no data in this sample ticket. They will appear as XML comments in the payload below.
                </p>
              )}
            </div>
          )}

          {/* ── XML Block ── */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <SectionHeading>XML Sent to LLM</SectionHeading>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground hover:text-foreground -mt-2"
                onClick={() => {
                  navigator.clipboard.writeText(previewData.xml);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="w-3.5 h-3.5 mr-1 text-green-500" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <pre className="text-xs font-mono bg-muted/40 border border-border rounded-lg p-3 overflow-x-auto whitespace-pre leading-relaxed text-foreground max-h-72 -mt-1">
              {previewData.xml}
            </pre>
          </div>

          {/* ── System Prompt (collapsible) ── */}
          <div className="rounded-lg border border-border overflow-hidden">
            <button
              className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-muted/30 transition-colors"
              onClick={() => setSystemPromptOpen((v) => !v)}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">LLM Instructions (System Prompt)</span>
              <span className={cn('text-muted-foreground transition-transform text-xs', systemPromptOpen && 'rotate-180')}>▼</span>
            </button>

            {systemPromptOpen && (
              <div className="px-3 pb-3 space-y-2.5 border-t border-border bg-muted/10">
                <p className="text-[11px] text-muted-foreground pt-2">
                  This is sent as the system instruction before every ticket. It tells the LLM what to extract and what JSON schema to return.
                </p>
                {/* Key rules highlighted */}
                <div className="grid grid-cols-1 gap-1">
                  {[
                    { label: 'primary_fields', color: 'blue', note: 'Main extraction source — title, description, acceptance criteria' },
                    { label: 'context_fields', color: 'purple', note: 'Supplementary only — do not treat as primary source' },
                  ].map(({ label, color, note }) => (
                    <div key={label} className={cn('flex items-start gap-1.5 p-1.5 rounded text-[11px] border',
                      color === 'blue' ? 'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-300'
                        : 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-300'
                    )}>
                      <code className="font-mono font-semibold flex-shrink-0">&lt;{label}&gt;</code>
                      <span className="text-muted-foreground">{note}</span>
                    </div>
                  ))}
                </div>
                <pre className="text-[11px] font-mono bg-muted/40 border border-border rounded p-2.5 overflow-x-auto whitespace-pre-wrap leading-relaxed text-foreground max-h-48">
                  {previewData.systemPrompt}
                </pre>
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}
