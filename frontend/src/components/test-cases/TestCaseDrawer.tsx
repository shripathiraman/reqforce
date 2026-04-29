import { useState, useEffect } from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { TypeBadge } from '@/components/shared/TypeBadge';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useTestCase } from '@/hooks/useTestCases';
import {
  useApproveTestCase,
  useRejectTestCase,
  useRegenerateTestCase,
  useEditTestCase,
} from '@/hooks/useTestCaseMutations';
import { useAuth } from '@/providers/AuthProvider';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';
import { EvalScoreCard } from './EvalScoreCard';
import { toast } from 'sonner';
import { getErrorMessage } from '@/utils/http';
import {
  X,
  Edit,
  Save,
  Plus,
  Trash2,
  CheckCircle,
  XCircle,
  RotateCcw,
  MessageSquare,
  Loader2,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { TestCasePriority, TestStep } from '@/types/test-case.types';

interface TestCaseDrawerProps {
  testCaseId: string | null;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 mb-0.5">
      {children}
    </p>
  );
}

function MetaItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
        {label}
      </p>
      <div className="text-[13px] font-bold text-slate-700 leading-tight">
        {children}
      </div>
    </div>
  );
}

interface StepsEditorProps {
  steps: TestStep[];
  editing: boolean;
  onChange: (steps: TestStep[]) => void;
}

function StepsEditor({ steps, editing, onChange }: StepsEditorProps) {
  const handleAdd = () => {
    const next: TestStep = {
      stepNumber: steps.length > 0 ? Math.max(...steps.map((s) => s.stepNumber)) + 1 : 1,
      action: '',
      expectedResult: '',
    };
    onChange([...steps, next]);
  };

  const handleDelete = (stepNumber: number) => {
    onChange(steps.filter((s) => s.stepNumber !== stepNumber));
  };

  const handleChange = (stepNumber: number, field: keyof TestStep, value: string) => {
    onChange(steps.map((s) => (s.stepNumber === stepNumber ? { ...s, [field]: value } : s)));
  };

  if (!editing) {
    if (steps.length === 0) {
      return <p className="text-sm text-muted-foreground">No steps defined.</p>;
    }
    return (
      <div className="rounded-md border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-2 text-left font-medium w-8">#</th>
              <th className="px-3 py-2 text-left font-medium">Action</th>
              <th className="px-3 py-2 text-left font-medium">Expected Result</th>
            </tr>
          </thead>
          <tbody>
            {steps.map((step) => (
              <tr key={step.stepNumber} className="border-b last:border-0">
                <td className="px-3 py-2 text-muted-foreground">{step.stepNumber}</td>
                <td className="px-3 py-2">{step.action}</td>
                <td className="px-3 py-2">{step.expectedResult}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {steps.length === 0 ? (
        <p className="text-sm text-muted-foreground">No steps. Click "Add Step" to begin.</p>
      ) : (
        steps.map((step) => (
          <div key={step.stepNumber} className="rounded-lg border bg-background p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-muted-foreground">
                Step {step.stepNumber}
              </span>
              <button
                type="button"
                onClick={() => handleDelete(step.stepNumber)}
                className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Action</label>
              <Input
                value={step.action}
                onChange={(e) => handleChange(step.stepNumber, 'action', e.target.value)}
                placeholder="What the user does"
                className="mt-1 h-8 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Expected Result</label>
              <Input
                value={step.expectedResult}
                onChange={(e) => handleChange(step.stepNumber, 'expectedResult', e.target.value)}
                placeholder="What should happen"
                className="mt-1 h-8 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Input Data</label>
              <Input
                value={step.inputData || ''}
                onChange={(e) => handleChange(step.stepNumber, 'inputData', e.target.value)}
                placeholder="Parameters / input (optional)"
                className="mt-1 h-8 text-sm"
              />
            </div>
          </div>
        ))
      )}
      <Button variant="outline" size="sm" onClick={handleAdd}>
        <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Step
      </Button>
    </div>
  );
}

interface RejectPanelProps {
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  isLoading: boolean;
}

function RejectPanel({ onConfirm, onCancel, isLoading }: RejectPanelProps) {
  const [reason, setReason] = useState('');
  return (
    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 space-y-2">
      <p className="text-sm font-medium text-destructive">Enter rejection reason:</p>
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Why is this test case being rejected?"
        className="h-8 text-sm"
        autoFocus
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={!reason.trim() || isLoading}
          onClick={() => onConfirm(reason.trim())}
        >
          {isLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          Confirm Rejection
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function TestCaseDrawer({
  testCaseId,
  onClose,
  onNavigate,
  hasPrev = false,
  hasNext = false,
}: TestCaseDrawerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [showRejectPanel, setShowRejectPanel] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editModule, setEditModule] = useState('');
  const [editPriority, setEditPriority] = useState<TestCasePriority>('medium');
  const [editTags, setEditTags] = useState('');
  const [editSteps, setEditSteps] = useState<TestStep[]>([]);

  const { user } = useAuth();
  const editFeatureEnabled = useFeatureFlag('test_case_editor_tiptap');
  const { data: testCase, isLoading, error } = useTestCase(testCaseId ?? '', !!testCaseId);
  const approveMutation = useApproveTestCase();
  const rejectMutation = useRejectTestCase();
  const regenerateMutation = useRegenerateTestCase();
  const editMutation = useEditTestCase();

  const isMutating =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    regenerateMutation.isPending ||
    editMutation.isPending;

  const canEdit =
    editFeatureEnabled &&
    (user?.role === 'admin' || user?.role === 'qa_lead' || user?.role === 'qa_tester');
  const canApproveReject = user?.role === 'admin' || user?.role === 'qa_lead';

  useEffect(() => {
    if (testCase) {
      setEditTitle(testCase.title);
      setEditModule(testCase.module || '');
      setEditPriority(testCase.priority);
      setEditTags((testCase.tags ?? []).join(', '));
      setEditSteps(testCase.steps ?? []);
    }
  }, [testCase]);

  useEffect(() => {
    if (!testCaseId) {
      setIsEditing(false);
      setShowRejectPanel(false);
    }
  }, [testCaseId]);

  const handleClose = () => {
    setIsEditing(false);
    setShowRejectPanel(false);
    onClose();
  };

  const handleApprove = () => {
    if (!testCase) return;
    approveMutation.mutate(testCase.id, {
      onSuccess: () => {
        toast.success('Test case approved');
        handleClose();
      },
      onError: (err) => toast.error(getErrorMessage(err, 'Failed to approve test case')),
    });
  };

  const handleReject = (reason: string) => {
    if (!testCase) return;
    rejectMutation.mutate(
      { id: testCase.id, reason },
      {
        onSuccess: () => {
          toast.success('Test case rejected');
          setShowRejectPanel(false);
          handleClose();
        },
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to reject test case')),
      },
    );
  };

  const handleRegenerate = () => {
    if (!testCase) return;
    regenerateMutation.mutate(testCase.id, {
      onSuccess: () => {
        toast.success('Test case queued for regeneration');
        handleClose();
      },
      onError: (err) => toast.error(getErrorMessage(err, 'Failed to regenerate test case')),
    });
  };

  const handleSave = () => {
    if (!testCase) return;

    // Clean up steps to remove DB-specific fields that fail backend validation
    const cleanedSteps = editSteps.map((step) => ({
      stepNumber: step.stepNumber,
      action: step.action,
      expectedResult: step.expectedResult,
      ...(step.inputData !== undefined && { inputData: step.inputData }),
      ...(step.precondition !== undefined && { precondition: step.precondition }),
    }));

    editMutation.mutate(
      {
        id: testCase.id,
        title: editTitle,
        module: editModule,
        priority: editPriority,
        tags: editTags.split(',').map((t) => t.trim()).filter(Boolean),
        steps: cleanedSteps,
      },
      {
        onSuccess: () => {
          toast.success('Test case updated');
          setIsEditing(false);
        },
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to update test case')),
      },
    );
  };

  return (
    <Sheet open={!!testCaseId} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[640px] flex flex-col p-0 gap-0"
        hideCloseButton
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Test Case Detail</SheetTitle>
          <SheetDescription>View and manage test case details.</SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="flex flex-col h-full">
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <div className="h-8 w-8 rounded bg-muted animate-pulse" />
                  <div className="h-8 w-8 rounded bg-muted animate-pulse" />
                </div>
                <div className="mx-auto h-5 w-32 rounded bg-muted animate-pulse" />
                <div className="h-8 w-8 rounded bg-muted animate-pulse" />
              </div>
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="h-6 w-24 rounded bg-muted animate-pulse" />
                <div className="flex gap-2">
                  <div className="h-6 w-16 rounded bg-muted animate-pulse" />
                  <div className="h-6 w-16 rounded bg-muted animate-pulse" />
                </div>
              </div>
            </div>
            <div className="flex-1 px-6 py-4 space-y-4">
              <div className="h-4 w-full rounded bg-muted animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
              <div className="h-32 w-full mt-4 rounded bg-muted animate-pulse" />
            </div>
          </div>
        ) :
 error || !testCase ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-6 text-center">
            <p className="text-muted-foreground text-sm">Failed to load test case.</p>
            <Button variant="outline" size="sm" onClick={handleClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {/* Standard Header Row 1 */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background shadow-sm">
              <div className="flex items-center justify-between px-6 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center bg-muted/50 rounded-md p-0.5 border">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 hover:bg-background"
                      disabled={!hasPrev || !onNavigate}
                      onClick={() => hasPrev && onNavigate && onNavigate('prev')}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 hover:bg-background"
                      disabled={!hasNext || !onNavigate}
                      onClick={() => hasNext && onNavigate && onNavigate('next')}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </div>
                  {testCase.testCaseId && (
                    <code className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-600 border border-slate-200">
                      TC-{testCase.testCaseId}
                    </code>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 mr-2">
                    <StatusBadge status={testCase.status} />
                    <PriorityBadge priority={testCase.priority} />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 rounded-full hover:bg-muted"
                    onClick={handleClose}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Title display */}
              {!isEditing ? (
                <div className="px-6 pb-3">
                  <h2 className="text-base font-bold leading-tight text-slate-800">
                    {testCase.title}
                  </h2>
                </div>
              ) : (
                <div className="px-6 pb-3">
                  <Input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="h-9 font-bold text-base"
                  />
                </div>
              )}
            </div>

            {/* Tabs body */}
            <div className="flex-1 overflow-hidden flex flex-col">
              <Tabs defaultValue="overview" className="flex flex-col h-full">
                <TabsList className="px-6 justify-start rounded-none border-b bg-transparent h-auto py-0 shrink-0 gap-0">
                  <TabsTrigger
                    value="overview"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-2.5 text-sm"
                  >
                    Overview
                  </TabsTrigger>
                  <TabsTrigger
                    value="steps"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-2.5 text-sm"
                  >
                    Steps ({(testCase.steps ?? []).length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="comments"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-2.5 text-sm"
                  >
                    Comments
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="flex-1 overflow-hidden px-6 py-2 mt-0 space-y-2">
                  <EvalScoreCard testCaseId={testCase.id} />

                  {/* Metadata */}
                  <div className="grid grid-cols-2 gap-x-8 gap-y-1.5 p-3 rounded-xl bg-slate-50/50 border border-slate-100 shadow-inner">
                    {isEditing ? (
                      <>
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Module
                          </label>
                          <Input
                            value={editModule}
                            onChange={(e) => setEditModule(e.target.value)}
                            placeholder="Module name"
                            className="mt-1 h-8 text-sm"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Priority
                          </label>
                          <Select value={editPriority} onValueChange={(v) => setEditPriority(v as TestCasePriority)}>
                            <SelectTrigger className="mt-1 h-8 text-sm">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="high">High</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="low">Low</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-2">
                          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Tags (comma-separated)
                          </label>
                          <Input
                            value={editTags}
                            onChange={(e) => setEditTags(e.target.value)}
                            placeholder="smoke, regression, ui"
                            className="mt-1 h-8 text-sm"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <MetaItem label="Module">{testCase.module || '—'}</MetaItem>
                        <MetaItem label="Ticket">
                          <span className="font-mono text-xs font-semibold">
                            {testCase.traceabilityLink || testCase.ticketKey || '—'}
                          </span>
                        </MetaItem>
                        <MetaItem label="Cost">
                          €{Number(testCase.estimatedCostEur ?? 0).toFixed(4)}
                        </MetaItem>
                        <MetaItem label="Model">{testCase.generatedByModel || '—'}</MetaItem>
                      </>
                    )}
                  </div>

                  {/* Tags (read-only) */}
                  {!isEditing && (testCase.tags ?? []).length > 0 && (
                    <div>
                      <SectionLabel>Tags</SectionLabel>
                      <div className="flex flex-wrap gap-1.5">
                        {(testCase.tags ?? []).map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rejection reason */}
                  {testCase.rejectionReason && (
                    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
                      <SectionLabel>Rejection Reason</SectionLabel>
                      <p className="text-sm text-destructive">{testCase.rejectionReason}</p>
                    </div>
                  )}

                  {/* Approved info */}
                  {testCase.approvedAt && (
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30 p-3">
                      <SectionLabel>Approved</SectionLabel>
                      <p className="text-sm text-emerald-700 dark:text-emerald-300">
                        {new Date(testCase.approvedAt).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  )}

                  {/* Inline rejection confirm */}
                  {showRejectPanel && (
                    <RejectPanel
                      onConfirm={handleReject}
                      onCancel={() => setShowRejectPanel(false)}
                      isLoading={rejectMutation.isPending}
                    />
                  )}
                </TabsContent>

                <TabsContent value="steps" className="flex-1 overflow-y-auto px-6 py-5 mt-0">
                  <StepsEditor
                    steps={isEditing ? editSteps : (testCase.steps ?? [])}
                    editing={isEditing}
                    onChange={setEditSteps}
                  />
                </TabsContent>

                <TabsContent
                  value="comments"
                  className="flex-1 overflow-y-auto px-6 py-5 mt-0 flex flex-col items-center justify-center gap-3 text-center"
                >
                  <MessageSquare className="h-8 w-8 text-muted-foreground/40" />
                  <p className="text-sm font-medium text-muted-foreground">Comments coming soon</p>
                  <p className="text-xs text-muted-foreground max-w-xs">
                    Reviewer comments and audit history will be available in an upcoming release.
                  </p>
                </TabsContent>
              </Tabs>
            </div>

            {/* Footer */}
            <div className="border-t px-6 py-4 shrink-0 flex items-center gap-2 flex-wrap">
              {isEditing ? (
                <>
                  <Button
                    size="sm"
                    variant="default"
                    disabled={isMutating}
                    onClick={handleSave}
                  >
                    {editMutation.isPending && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    <Save className="mr-1.5 h-3.5 w-3.5" /> Save Changes
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isMutating}
                    onClick={() => setIsEditing(false)}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  {canApproveReject && testCase.status === 'pending_review' && (
                    <>
                      <Button
                        size="sm"
                        variant="default"
                        disabled={isMutating}
                        onClick={handleApprove}
                      >
                        {approveMutation.isPending && (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        )}
                        <CheckCircle className="mr-1.5 h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isMutating}
                        onClick={() => setShowRejectPanel(true)}
                      >
                        <XCircle className="mr-1.5 h-3.5 w-3.5" /> Reject
                      </Button>
                    </>
                  )}
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isMutating}
                      onClick={() => {
                        setIsEditing(true);
                        setShowRejectPanel(false);
                      }}
                    >
                      <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isMutating}
                    onClick={handleRegenerate}
                    className="text-muted-foreground ml-auto"
                  >
                    {regenerateMutation.isPending && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Regenerate
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
