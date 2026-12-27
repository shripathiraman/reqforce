import { useEffect, useState } from 'react';
import { Loader2, Save, X, Terminal, AlertCircle, Info } from 'lucide-react';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useTemplatePrompt, useSyncTemplatePrompt } from '@/hooks/useScoringConfig';
import type { ScoringTemplate } from '@/types/scoring-config.types';

interface Props {
  open: boolean;
  template: ScoringTemplate | null;
  onClose: () => void;
}

export function PromptEditorSheet({ open, template, onClose }: Props) {
  const { data: promptData, isLoading, refetch } = useTemplatePrompt(template?.id ?? '', open);
  const syncMutation = useSyncTemplatePrompt();
  
  const [localPrompt, setLocalPrompt] = useState('');
  const isDirty = localPrompt !== (promptData?.prompt ?? '');

  useEffect(() => {
    if (promptData?.prompt) {
      setLocalPrompt(promptData.prompt);
    }
  }, [promptData]);

  const handleSave = () => {
    if (!template) return;
    syncMutation.mutate(
      { id: template.id, prompt: localPrompt },
      {
        onSuccess: () => {
          toast.success('Prompt synced to Langfuse');
          refetch();
        },
        onError: () => toast.error('Failed to sync prompt'),
      }
    );
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col overflow-hidden p-0 sm:max-w-3xl" side="right" hideCloseButton>
        <SheetTitle className="sr-only">Prompt Editor</SheetTitle>

        {/* Header */}
        <div className="sticky top-0 z-10 shrink-0 border-b bg-background px-6 pt-6 pb-4">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Terminal className="w-5 h-5 text-violet-600" />
                <h2 className="text-lg font-bold text-foreground">Prompt Editor</h2>
                {promptData?.isDynamic && (
                  <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 animate-pulse">
                    LIVE: LANGFUSE
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Edit the system prompt for <span className="font-semibold text-foreground">{template?.name}</span>.
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full">
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-muted/10">
          {!template?.langfusePromptName ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Not Linked</AlertTitle>
              <AlertDescription>
                This template is not linked to a Langfuse prompt name. Any changes will only update the local fallback.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="bg-blue-50/50 border-blue-200">
              <Info className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-800 text-xs">
                Changes saved here will create a new version in Langfuse and tag it as <span className="font-bold underline">production</span>.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-3 flex-1 flex flex-col h-[60vh]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                System Prompt (XML Foundation)
              </label>
              {promptData?.version && (
                <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                  Langfuse v{promptData.version}
                </span>
              )}
            </div>
            
            {isLoading ? (
              <div className="flex-1 flex items-center justify-center border-2 border-dashed rounded-xl bg-background">
                <Loader2 className="w-8 h-8 animate-spin text-violet-500" />
              </div>
            ) : (
              <textarea
                value={localPrompt}
                onChange={(e) => setLocalPrompt(e.target.value)}
                className="flex-1 w-full rounded-xl border border-border bg-background p-4 font-mono text-sm leading-relaxed focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none resize-none shadow-inner"
                spellCheck={false}
              />
            )}
          </div>
          
          <div className="rounded-xl border bg-violet-50/30 p-4 border-violet-100">
            <h4 className="text-xs font-bold text-violet-900 uppercase mb-2">Available Variables</h4>
            <div className="flex flex-wrap gap-2">
              {['title', 'description', 'acceptanceCriteria', 'ruleScore', 'firedRules'].map(v => (
                <Badge key={v} variant="secondary" className="bg-white border-violet-200 text-violet-700 font-mono text-[10px]">
                  {`{{${v}}}`}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-10 shrink-0 border-t bg-background px-6 py-4">
          <div className="flex items-center justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={syncMutation.isPending}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={syncMutation.isPending || !isDirty || !template?.langfusePromptName}
              className="bg-violet-600 hover:bg-violet-700 text-white font-semibold"
            >
              {syncMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Sync to Langfuse
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
