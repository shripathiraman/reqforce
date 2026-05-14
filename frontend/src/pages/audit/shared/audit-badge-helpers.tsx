import React, { useState, useMemo } from 'react';
import { Copy, Check } from 'lucide-react';
import { parseADFToText } from '@/utils/parse-adf';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import type { AuditActionType, AuditEntityType } from '@/types/audit.types';

export function getActionBadge(action: AuditActionType) {
  const map: Record<string, { label: string; className: string }> = {
    login: { label: 'Login', className: 'bg-blue-500/10 text-blue-700 dark:text-blue-400' },
    generate: { label: 'Generate', className: 'bg-violet-500/10 text-violet-700 dark:text-violet-400' },
    approve: { label: 'Approve', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
    reject: { label: 'Reject', className: 'bg-red-500/10 text-red-700 dark:text-red-400' },
    new: { label: 'New', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
    edit: { label: 'Edit', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
    delete: { label: 'Delete', className: 'bg-red-500/10 text-red-700 dark:text-red-400' },
    regenerate: { label: 'Regenerate', className: 'bg-purple-500/10 text-purple-700 dark:text-purple-400' },
    export: { label: 'Export', className: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400' },
    config_change: { label: 'Config Change', className: 'bg-orange-500/10 text-orange-700 dark:text-orange-400' },
    user_create: { label: 'User Create', className: 'bg-teal-500/10 text-teal-700 dark:text-teal-400' },
    user_update: { label: 'User Update', className: 'bg-sky-500/10 text-sky-700 dark:text-sky-400' },
    parse: { label: 'Parse', className: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400' },
    password_changed: { label: 'Password Changed', className: 'bg-rose-500/10 text-rose-700 dark:text-rose-400' },
    integration_connected: { label: 'Integration', className: 'bg-lime-500/10 text-lime-700 dark:text-lime-400' },
    template_create: { label: 'Template Create', className: 'bg-teal-500/10 text-teal-700 dark:text-teal-400' },
    template_update: { label: 'Template Update', className: 'bg-sky-500/10 text-sky-700 dark:text-sky-400' },
    template_delete: { label: 'Template Delete', className: 'bg-red-500/10 text-red-700 dark:text-red-400' },
    scoring_config_update: { label: 'Config Update', className: 'bg-orange-500/10 text-orange-700 dark:text-orange-400' },
    scoring_config_rollback: { label: 'Config Rollback', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  };
  return map[action] || { label: action, className: 'bg-muted text-muted-foreground' };
}

export function getEntityBadge(entity: AuditEntityType) {
  const map: Record<string, { label: string; className: string }> = {
    test_case: { label: 'Test Case', className: 'border-violet-300 text-violet-700 dark:border-violet-700 dark:text-violet-400' },
    test_step: { label: 'Test Step', className: 'border-purple-300 text-purple-700 dark:border-purple-700 dark:text-purple-400' },
    jira_ticket: { label: 'Jira Ticket', className: 'border-blue-300 text-blue-700 dark:border-blue-700 dark:text-blue-400' },
    user: { label: 'User', className: 'border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-400' },
    settings: { label: 'Settings', className: 'border-orange-300 text-orange-700 dark:border-orange-700 dark:text-orange-400' },
    configuration: { label: 'Configuration', className: 'border-blue-300 text-blue-700 dark:border-blue-700 dark:text-blue-400' },
    export: { label: 'Export', className: 'border-cyan-300 text-cyan-700 dark:border-cyan-700 dark:text-cyan-400' },
    template: { label: 'Template', className: 'border-teal-300 text-teal-700 dark:border-teal-700 dark:text-teal-400' },
    scoring_config: { label: 'Scoring Config', className: 'border-orange-300 text-orange-700 dark:border-orange-700 dark:text-orange-400' },
  };
  return map[entity] || { label: entity, className: 'border-muted text-muted-foreground' };
}

export function getRoleBadge(role: string) {
  const map: Record<string, string> = {
    admin: 'bg-red-500/10 text-red-700 dark:text-red-400',
    qa_lead: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
    qa_tester: 'bg-slate-500/10 text-slate-700 dark:text-slate-400',
  };
  return map[role] || 'bg-muted text-muted-foreground';
}

export function SnapshotValue({
  value,
  type,
  changed,
}: {
  value: unknown;
  type: 'before' | 'after';
  changed: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const { displayNode, rawString } = useMemo(() => {
    if (value === undefined || value === null) {
      return {
        displayNode: <span className="italic text-muted-foreground/50">—</span>,
        rawString: '',
      };
    }

    let processedValue = value;

    if (typeof value === 'string' && (value.trim().startsWith('{') || value.trim().startsWith('['))) {
      try {
        const parsed = JSON.parse(value);
        if (typeof parsed === 'object' && parsed !== null) processedValue = parsed;
      } catch {
        // not JSON
      }
    }

    if (typeof processedValue === 'string' && processedValue.includes('{"type":')) {
      const parsedAdf = parseADFToText(processedValue);
      if (parsedAdf !== processedValue) {
        return {
          displayNode: <div className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed">{parsedAdf}</div>,
          rawString: parsedAdf,
        };
      }
    }

    if (typeof processedValue === 'object' && processedValue !== null) {
      const renderStructured = (obj: any, depth = 0): React.ReactNode => {
        if (obj === null || obj === undefined) return <span className="italic text-muted-foreground/50">—</span>;
        if (typeof obj !== 'object') return <span className="break-all font-sans">{String(obj)}</span>;

        if (Array.isArray(obj)) {
          if (obj.length === 0) return <span className="text-muted-foreground/40 italic">empty list</span>;
          return (
            <div className="space-y-3 mt-2">
              {obj.map((item, i) => (
                <div key={i} className="rounded-md border bg-muted/30 p-3 relative shadow-sm">
                  <div className="absolute -top-2.5 -left-2.5 bg-primary text-primary-foreground rounded-full h-5 w-5 flex items-center justify-center text-[9px] font-bold shadow-sm ring-2 ring-background">
                    {i + 1}
                  </div>
                  {renderStructured(item, depth + 1)}
                </div>
              ))}
            </div>
          );
        }

        const entries = Object.entries(obj);
        if (entries.length === 0) return <span className="text-muted-foreground/40 italic">empty object</span>;

        return (
          <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 py-1">
            {entries.map(([k, v]) => (
              <React.Fragment key={k}>
                <span className="text-[9px] font-bold text-muted-foreground/80 uppercase tracking-tight self-start pt-1 font-sans min-w-[60px]">
                  {k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim()}
                </span>
                <div className="text-[11px] text-foreground font-medium leading-snug">
                  {typeof v === 'object' && v !== null ? renderStructured(v, depth + 1) : (
                    <span className="break-all font-sans">{String(v)}</span>
                  )}
                </div>
              </React.Fragment>
            ))}
          </div>
        );
      };

      return {
        displayNode: <div className="py-1">{renderStructured(processedValue)}</div>,
        rawString: JSON.stringify(processedValue, null, 2),
      };
    }

    return {
      displayNode: <div className="break-all font-sans text-[11px] font-medium">{String(processedValue)}</div>,
      rawString: String(processedValue),
    };
  }, [value]);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(rawString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group/value w-full min-h-[1.5rem]">
      <div
        className={cn(
          'transition-colors',
          changed
            ? type === 'before'
              ? 'text-red-600 dark:text-red-400'
              : 'text-emerald-600 dark:text-emerald-400'
            : 'text-muted-foreground',
        )}
      >
        {displayNode}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="absolute top-0 right-0 h-6 w-6 p-0 opacity-0 group-hover/value:opacity-100 transition-opacity z-10"
        onClick={handleCopy}
      >
        {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
      </Button>
    </div>
  );
}

function getFlattenedDiff(
  before: any,
  after: any,
  prefix = '',
): { path: string; beforeValue: any; afterValue: any }[] {
  const diffs: { path: string; beforeValue: any; afterValue: any }[] = [];

  const allKeys = new Set([
    ...Object.keys(before || {}),
    ...Object.keys(after || {}),
  ]);

  for (const key of Array.from(allKeys).sort()) {
    const bVal = before?.[key];
    const aVal = after?.[key];
    const fullPath = prefix ? `${prefix}.${key}` : key;

    if (JSON.stringify(bVal) === JSON.stringify(aVal)) continue;

    // If both are objects (not arrays), recurse
    if (
      typeof bVal === 'object' &&
      bVal !== null &&
      typeof aVal === 'object' &&
      aVal !== null &&
      !Array.isArray(bVal) &&
      !Array.isArray(aVal)
    ) {
      diffs.push(...getFlattenedDiff(bVal, aVal, fullPath));
    } else {
      // Leaf node or array changed
      diffs.push({ path: fullPath, beforeValue: bVal, afterValue: aVal });
    }
  }

  return diffs;
}

export function SnapshotDiff({
  before,
  after,
}: {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}) {
  const diffs = useMemo(() => getFlattenedDiff(before, after), [before, after]);

  if (!before && !after) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No snapshot data available.
      </p>
    );
  }

  if (diffs.length === 0 && (before || after)) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No changes detected between snapshots.
      </p>
    );
  }

  return (
    <div className="rounded-lg border overflow-hidden bg-card shadow-sm">
      <div className="grid grid-cols-3 bg-muted/50 px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-b">
        <span>Field Path</span>
        <span>Before Value</span>
        <span>After Value</span>
      </div>
      <div className="divide-y max-h-[500px] overflow-y-auto">
        {diffs.map((diff) => (
          <div
            key={diff.path}
            className="grid grid-cols-3 px-3 py-3 gap-4 items-start bg-amber-50/5 hover:bg-amber-50/10 dark:bg-amber-500/5 transition-colors"
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-bold text-foreground break-all">
                {diff.path}
              </span>
              <span className="text-[9px] text-muted-foreground/60 font-mono uppercase">
                {typeof diff.afterValue}
              </span>
            </div>
            <div className="text-[11px] text-red-600 dark:text-red-400 font-medium break-all">
               {diff.beforeValue === null || diff.beforeValue === undefined ? (
                 <span className="italic opacity-50">—</span>
               ) : typeof diff.beforeValue === 'object' ? (
                 JSON.stringify(diff.beforeValue)
               ) : (
                 String(diff.beforeValue)
               )}
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium break-all">
               {diff.afterValue === null || diff.afterValue === undefined ? (
                 <span className="italic opacity-50">—</span>
               ) : typeof diff.afterValue === 'object' ? (
                 JSON.stringify(diff.afterValue)
               ) : (
                 String(diff.afterValue)
               )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function countChangedFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): number {
  if (!before && !after) return 0;
  const allKeys = new Set<string>();
  if (before) Object.keys(before).forEach((k) => allKeys.add(k));
  if (after) Object.keys(after).forEach((k) => allKeys.add(k));
  let count = 0;
  allKeys.forEach((key) => {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) count++;
  });
  return count;
}
