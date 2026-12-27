import { useState } from 'react';
import { Plus, Sliders, Trash2, Pencil, Shield, Star, Building2, RefreshCw, Terminal } from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/shared/DataTable';
import type { ColumnDef } from '@tanstack/react-table';
import { useTemplates, useDeleteTemplate } from '@/hooks/useScoringConfig';
import type { ScoringTemplate } from '@/types/scoring-config.types';
import { TemplateFormSheet } from './TemplateFormSheet';
import { RuleBuilderSheet } from './RuleBuilderSheet';
import { TestConsoleTab } from './TestConsoleTab';
import { PromptEditorSheet } from './PromptEditorSheet';

export function RuleEnginePage() {
  const { data: templates = [], isLoading, refetch } = useTemplates();
  const deleteMutation = useDeleteTemplate();

  const [formTemplate, setFormTemplate] = useState<ScoringTemplate | null | 'new'>(null);
  const [builderState, setBuilderState] = useState<{ template: ScoringTemplate; mode: 'view' | 'edit' } | null>(null);
  const [promptEditorTemplate, setPromptEditorTemplate] = useState<ScoringTemplate | null>(null);

  const handleDelete = (template: ScoringTemplate) => {
    if (!confirm(`Delete template "${template.name}"? This cannot be undone.`)) return;
    deleteMutation.mutate(template.id, {
      onSuccess: () => toast.success(`Template "${template.name}" deleted`),
      onError: () => toast.error('Failed to delete template'),
    });
  };

  const columns: ColumnDef<ScoringTemplate>[] = [
    {
      header: 'Template',
      accessorKey: 'name',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <div className="flex flex-col gap-0.5 py-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">{t.name}</span>
              {t.isBuiltin && (
                <Badge variant="outline" className="text-[10px] font-bold px-1.5 py-0 border-blue-300 text-blue-600 dark:text-blue-400 dark:border-blue-800">
                  <Shield className="w-2.5 h-2.5 mr-1" />BUILT-IN
                </Badge>
              )}
              {t.tier === 'premium' && (
                <Badge variant="outline" className="text-[10px] font-bold px-1.5 py-0 border-amber-300 text-amber-600 dark:text-amber-400 dark:border-amber-800">
                  <Star className="w-2.5 h-2.5 mr-1" />PREMIUM
                </Badge>
              )}
            </div>
            {t.description && (
              <span className="text-xs text-muted-foreground line-clamp-1">{t.description}</span>
            )}
          </div>
        );
      },
    },
    {
      header: 'Industry',
      accessorKey: 'industry',
      cell: ({ row }) => {
        const industry = row.original.industry;
        return industry ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
            <Building2 className="w-3.5 h-3.5" />
            {industry}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground italic">General</span>
        );
      },
    },
    {
      header: 'Rules',
      id: 'rules',
      cell: ({ row }) => {
        const rules = row.original.rules ?? [];
        const enabled = rules.filter((r) => r.enabled).length;
        return (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs font-semibold">
              {enabled}/{rules.length} active
            </Badge>
            <span className="text-xs text-muted-foreground">
              {rules.reduce((sum, r) => sum + (r.enabled ? r.points : 0), 0)} pts max
            </span>
          </div>
        );
      },
    },
    {
      header: 'Version',
      accessorKey: 'version',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground font-mono">v{row.original.version}</span>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const t = row.original;
        return (
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-900 bg-transparent hover:bg-violet-50 dark:hover:bg-violet-900/20"
              onClick={() => setBuilderState({ template: t, mode: 'view' })}
            >
              <Sliders className="w-3.5 h-3.5 mr-1.5" />
              View Rules
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900 bg-transparent hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
              onClick={() => setPromptEditorTemplate(t)}
            >
              <Terminal className="w-3.5 h-3.5 mr-1.5" />
              Prompt
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900 bg-transparent hover:bg-blue-50 dark:hover:bg-blue-900/20"
              onClick={() => setFormTemplate(t)}
            >
              <Pencil className="w-3.5 h-3.5 mr-1.5" />
              Edit
            </Button>
            {!t.isBuiltin && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                onClick={() => handleDelete(t)}
                disabled={deleteMutation.isPending}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer
      title="Rule Engine"
      description="Manage scoring templates, rule conditions, and test configurations."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="h-9 font-semibold text-muted-foreground"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          <Button
            size="sm"
            className="h-9 font-semibold bg-violet-600 hover:bg-violet-700 text-white"
            onClick={() => setFormTemplate('new')}
          >
            <Plus className="w-4 h-4 mr-2" />
            New Template
          </Button>
        </div>
      }
    >
      <ErrorBoundary>
        <Tabs defaultValue="templates" className="space-y-6">
          <TabsList className="h-10">
            <TabsTrigger value="templates" className="text-sm font-semibold px-5">
              Templates
            </TabsTrigger>
            <TabsTrigger value="rules" className="text-sm font-semibold px-5">
              Rule Builder
            </TabsTrigger>
            <TabsTrigger value="test" className="text-sm font-semibold px-5">
              Test Console
            </TabsTrigger>
          </TabsList>

          {/* ── Templates Tab ─────────────────────────────────────── */}
          <TabsContent value="templates" className="space-y-4">
            <div className="flex items-center gap-4">
              <TemplateSummaryBadges templates={templates} />
            </div>
            <DataTable
              columns={columns}
              data={templates}
              isLoading={isLoading}
              className="border-none shadow-none"
              pageSize={15}
            />
          </TabsContent>

          {/* ── Rule Builder Tab ──────────────────────────────────── */}
          <TabsContent value="rules">
            <RuleBuilderInline
              templates={templates}
              onEditTemplate={(t) => setBuilderState({ template: t, mode: 'edit' })}
            />
          </TabsContent>

          {/* ── Test Console Tab ──────────────────────────────────── */}
          <TabsContent value="test">
            <TestConsoleTab templates={templates} />
          </TabsContent>
        </Tabs>
      </ErrorBoundary>

      {/* Template create/edit sheet */}
      <TemplateFormSheet
        open={formTemplate !== null}
        template={formTemplate === 'new' ? null : formTemplate}
        onClose={() => setFormTemplate(null)}
      />

      {/* Rule builder sheet */}
      <RuleBuilderSheet
        open={builderState !== null}
        readOnly={builderState?.mode === 'view'}
        onClose={() => setBuilderState(null)}
      />

      {/* Prompt editor sheet */}
      <PromptEditorSheet
        open={promptEditorTemplate !== null}
        template={promptEditorTemplate}
        onClose={() => setPromptEditorTemplate(null)}
      />
    </PageContainer>
  );
}

function TemplateSummaryBadges({ templates }: { templates: ScoringTemplate[] }) {
  const total = templates.length;
  const builtin = templates.filter((t) => t.isBuiltin).length;
  const premium = templates.filter((t) => t.tier === 'premium').length;
  const custom = total - builtin;

  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant="secondary" className="text-xs font-semibold">
        {total} Total
      </Badge>
      <Badge variant="outline" className="text-xs font-semibold border-blue-200 text-blue-600 dark:text-blue-400">
        {builtin} Built-in
      </Badge>
      <Badge variant="outline" className="text-xs font-semibold border-emerald-200 text-emerald-600 dark:text-emerald-400">
        {custom} Custom
      </Badge>
      {premium > 0 && (
        <Badge variant="outline" className="text-xs font-semibold border-amber-200 text-amber-600 dark:text-amber-400">
          {premium} Premium
        </Badge>
      )}
    </div>
  );
}

function RuleBuilderInline({
  templates,
  onEditTemplate,
}: {
  templates: ScoringTemplate[];
  onEditTemplate: (t: ScoringTemplate) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {templates.map((t) => (
        <div
          key={t.id}
          className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-3 hover:shadow-md transition-shadow"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-foreground text-sm">{t.name}</span>
              {t.industry && (
                <span className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">
                  {t.industry}
                </span>
              )}
            </div>
            <div className="flex gap-1 flex-wrap justify-end">
              {t.isBuiltin && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-blue-300 text-blue-600 dark:text-blue-400">
                  Built-in
                </Badge>
              )}
              {t.tier === 'premium' && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 text-amber-600">
                  Premium
                </Badge>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            {(t.rules ?? []).slice(0, 4).map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between text-xs rounded-lg bg-muted/40 px-3 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${rule.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
                  />
                  <span className={rule.enabled ? 'text-foreground font-medium' : 'text-muted-foreground line-through'}>
                    {rule.name}
                  </span>
                </div>
                <span className="font-mono font-bold text-muted-foreground">{rule.points}pt</span>
              </div>
            ))}
            {(t.rules ?? []).length > 4 && (
              <p className="text-[11px] text-muted-foreground text-center pt-0.5">
                +{t.rules.length - 4} more rules
              </p>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            className="mt-auto h-8 text-xs font-semibold text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-900 hover:bg-violet-50 dark:hover:bg-violet-900/20"
            onClick={() => onEditTemplate(t)}
          >
            <Sliders className="w-3.5 h-3.5 mr-1.5" />
            Edit Rules
          </Button>
        </div>
      ))}
    </div>
  );
}
