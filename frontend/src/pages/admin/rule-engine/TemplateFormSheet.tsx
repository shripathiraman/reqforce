import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCreateTemplate, useUpdateTemplate, useTemplates } from '@/hooks/useScoringConfig';
import type { ScoringTemplate, TemplateTier } from '@/types/scoring-config.types';

const BASE_INDUSTRY_OPTIONS = [
  { value: 'ecommerce', label: 'E-commerce' },
  { value: 'financial_services', label: 'Financial Services' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'generic', label: 'Generic' },
  { value: 'healthcare', label: 'Healthcare / HIPAA' },
  { value: 'fintech', label: 'FinTech' },
  { value: 'healthtech', label: 'HealthTech' },
  { value: 'saas', label: 'SaaS' },
  { value: 'logistics', label: 'Logistics' },
  { value: 'education', label: 'Education' },
  { value: 'government', label: 'Government' },
  { value: 'media', label: 'Media' },
  { value: 'retail', label: 'Retail' },
];

interface Props {
  open: boolean;
  template: ScoringTemplate | null;
  onClose: () => void;
}

interface FormState {
  name: string;
  description: string;
  industry: string;
  tier: TemplateTier;
  parentTemplateId: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  industry: '',
  tier: 'standard',
  parentTemplateId: '',
};

export function TemplateFormSheet({ open, template, onClose }: Props) {
  const isEdit = !!template;
  const { data: allTemplates = [] } = useTemplates();
  const createMutation = useCreateTemplate();
  const updateMutation = useUpdateTemplate();

  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  useEffect(() => {
    if (open) {
      setForm(
        template
          ? {
              name: template.name,
              description: template.description ?? '',
              industry: template.industry ?? '',
              tier: template.tier,
              parentTemplateId: template.parentTemplateId ?? '',
            }
          : EMPTY_FORM,
      );
    }
  }, [open, template]);

  const set = (field: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = () => {
    if (!form.name.trim()) {
      toast.error('Template name is required');
      return;
    }

    const payload: Partial<ScoringTemplate> = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      industry: form.industry || null,
      tier: form.tier,
      parentTemplateId: form.parentTemplateId || null,
      ...(isEdit ? {} : { rules: [], llmInstructionTags: [] }),
    };

    if (isEdit && template) {
      updateMutation.mutate(
        { id: template.id, payload },
        {
          onSuccess: () => {
            toast.success('Template updated');
            onClose();
          },
          onError: () => toast.error('Failed to update template'),
        },
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: () => {
          toast.success('Template created');
          onClose();
        },
        onError: () => toast.error('Failed to create template'),
      });
    }
  };

  const parentOptions = allTemplates.filter((t) => t.id !== template?.id);

  const sheetClassName = 'flex w-full flex-col overflow-hidden p-0 sm:max-w-[520px]';

  const currentIndustry = form.industry;
  const industryOptions = [...BASE_INDUSTRY_OPTIONS];
  if (
    currentIndustry &&
    currentIndustry !== '__none__' &&
    !industryOptions.some((o) => o.value === currentIndustry)
  ) {
    industryOptions.push({ value: currentIndustry, label: currentIndustry });
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className={sheetClassName} hideCloseButton>
        <SheetTitle className="sr-only">{isEdit ? 'Edit Template' : 'New Template'}</SheetTitle>

        {/* ── Sticky Header ── */}
        <div className="sticky top-0 z-10 shrink-0 border-b bg-background px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                {isEdit ? 'Edit Template' : 'New Template'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isEdit
                  ? 'Update template metadata. Rules are edited separately via the Rule Builder.'
                  : 'Create a new scoring template. Add rules after creation via the Rule Builder.'}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 rounded-full border border-violet-200 text-violet-600 hover:bg-violet-50 hover:text-violet-700 dark:border-violet-800 dark:text-violet-400 dark:hover:bg-violet-950"
              onClick={onClose}
              aria-label="Close drawer"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* ── Scrollable Body ── */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="tpl-name" className="text-xs font-semibold text-foreground">
              Name *
            </Label>
            <Input
              id="tpl-name"
              placeholder="e.g. FinTech Standard"
              value={form.name}
              onChange={(e) => set('name')(e.target.value)}
              className="bg-background text-sm h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tpl-desc" className="text-xs font-semibold text-foreground">
              Description
            </Label>
            <Textarea
              id="tpl-desc"
              placeholder="Briefly describe this template's purpose..."
              value={form.description}
              onChange={(e) => set('description')(e.target.value)}
              className="bg-background resize-none text-sm"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Industry</Label>
              <Select value={form.industry || '__none__'} onValueChange={(v) => set('industry')(v === '__none__' ? '' : v)}>
                <SelectTrigger className="bg-background h-9 text-sm">
                  <SelectValue placeholder="General (no industry)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">General</SelectItem>
                  {industryOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Tier</Label>
              <Select value={form.tier} onValueChange={(v) => set('tier')(v as TemplateTier)}>
                <SelectTrigger className="bg-background h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">Standard</SelectItem>
                  <SelectItem value="premium">Premium</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-foreground">
              Parent Template (Inheritance)
            </Label>
            <Select
              value={form.parentTemplateId || '__none__'}
              onValueChange={(v) => set('parentTemplateId')(v === '__none__' ? '' : v)}
            >
              <SelectTrigger className="bg-background h-9 text-sm">
                <SelectValue placeholder="No parent (root template)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No parent</SelectItem>
                {parentOptions.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              Child templates inherit and merge rules from the parent chain.
            </p>
          </div>
        </div>

        {/* ── Sticky Footer ── */}
        <div className="sticky bottom-0 z-10 shrink-0 border-t bg-background px-5 py-3">
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={isPending} className="text-xs font-medium">
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={isPending}
              className="text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white"
            >
              {isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              {isEdit ? 'Save Changes' : 'Create Template'}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
