import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/shared/IconButton';
import { MultiSelectCombobox } from '@/components/ui/multi-select-combobox';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RefreshCw, Save, Zap, Users, Settings2, UserPlus, UserMinus, Plus, Trash2, Eye, Copy, X } from 'lucide-react';
import type { SkipCondition, ConditionOperator, FieldAssignment, FieldRole, SystemColumn } from '@/types/jira.types';

import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { useJiraProjectConfig, useJiraProjectMeta, useProjectMembers } from '@/hooks/useJira';
import { useSaveProjectConfig, useAddProjectMember, useRemoveProjectMember } from '@/hooks/useJiraMutations';
import { useAllUsers } from '@/hooks/useUsers';
import type { JiraProject } from '@/types/jira.types';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { SYSTEM_COLUMNS, resolveFieldName } from './jira-fields';
import { SectionHeading } from './SectionHeading';
import { PromptPreviewTab } from './PromptPreviewTab';

const CONDITIONABLE_FIELDS = [
  { id: 'acceptanceCriteria', name: 'Acceptance Criteria' },
  { id: 'description', name: 'Description' },
  { id: 'labels', name: 'Labels' },
  { id: 'storyPoints', name: 'Story Points' },
  { id: 'priority', name: 'Priority' },
  { id: 'summary', name: 'Summary' },
];

const OPERATORS: { value: ConditionOperator; label: string }[] = [
  { value: 'isEmpty', label: 'is empty' },
  { value: 'isNotEmpty', label: 'is not empty' },
  { value: 'equals', label: 'equals' },
  { value: 'notEquals', label: 'does not equal' },
  { value: 'contains', label: 'contains' },
  { value: 'hasLabel', label: 'has label' },
];

const needsValue = (op: ConditionOperator) => !['isEmpty', 'isNotEmpty'].includes(op);

const ROLE_OPTIONS: { value: FieldRole; label: string; color: string }[] = [
  { value: 'primary', label: 'Primary', color: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' },
  { value: 'context', label: 'Context', color: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30' },
  { value: 'excluded', label: 'Excluded', color: 'bg-muted text-muted-foreground border-border' },
];

function roleBadgeClass(role: FieldRole): string {
  return ROLE_OPTIONS.find((r) => r.value === role)?.color ?? '';
}

interface FieldAssignmentPickerProps {
  availableFields: { id: string; name: string; custom: boolean }[];
  assignments: FieldAssignment[];
  onChange: (next: FieldAssignment[]) => void;
  emptyText?: string;
}

function FieldAssignmentPicker({ availableFields, assignments, onChange, emptyText }: FieldAssignmentPickerProps) {
  const assignedIds = new Set(assignments.map((a) => a.id));
  const unassigned = availableFields.filter((f) => !assignedIds.has(f.id));

  const addField = (fieldId: string) => {
    const field = availableFields.find((f) => f.id === fieldId);
    if (!field) return;
    onChange([...assignments, { id: fieldId, role: 'primary' }]);
  };

  const removeField = (fieldId: string) => {
    onChange(assignments.filter((a) => a.id !== fieldId));
  };

  const setRole = (fieldId: string, role: FieldRole) => {
    onChange(assignments.map((a) => (a.id === fieldId ? { ...a, role } : a)));
  };

  const setMapping = (fieldId: string, mapTo: SystemColumn | undefined) => {
    onChange(
      assignments.map((a) =>
        a.id === fieldId ? { ...a, mapTo } : a,
      ),
    );
  };


  const nameFor = (id: string) => resolveFieldName(id, availableFields);
  const isCustom = (id: string) => availableFields.find((f) => f.id === id)?.custom ?? false;

  return (
    <div className="space-y-2">
      {/* Assigned fields list */}
      {assignments.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border rounded-lg">
          No fields selected — leave empty to send all fields to the LLM.
        </p>
      ) : (
        <div className="space-y-1.5">
          {assignments.map((a) => (
            <div key={a.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-muted/20">
              <div className="flex-1 min-w-0">
                <span className="text-sm font-medium text-foreground truncate">{nameFor(a.id)}</span>
                {isCustom(a.id) && (
                  <span className="ml-2 text-[10px] uppercase tracking-wider text-muted-foreground">custom</span>
                )}
              </div>
              <Select value={a.role} onValueChange={(v) => setRole(a.id, v as FieldRole)}>
                <SelectTrigger aria-label={`Role of ${nameFor(a.id)}`} className={cn('h-7 text-xs w-28 flex-shrink-0 border font-medium', roleBadgeClass(a.role))}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r.value} value={r.value} className="text-xs">
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={a.mapTo || 'none'}
                onValueChange={(v) => setMapping(a.id, v === 'none' ? undefined : (v as SystemColumn))}
              >
                <SelectTrigger aria-label={`Map ${nameFor(a.id)} to`} className="h-7 text-[10px] w-32 flex-shrink-0 border font-medium bg-muted/40">
                  <SelectValue placeholder="Map to..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs italic text-muted-foreground">None (No mapping)</SelectItem>
                  {SYSTEM_COLUMNS.map((col) => (
                    <SelectItem key={col.value} value={col.value} className="text-xs">
                      {col.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-red-500"
                aria-label={`Remove field ${nameFor(a.id)}`}
                onClick={() => removeField(a.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Add field picker */}
      {unassigned.length > 0 && (
        <Select onValueChange={addField} value="">
          <SelectTrigger aria-label="Add field" className="h-8 text-xs text-muted-foreground border-dashed">
            <Plus className="w-3.5 h-3.5 mr-1" />
            <SelectValue placeholder="Add field..." />
          </SelectTrigger>
          <SelectContent>
            {unassigned.map((f) => (
              <SelectItem key={f.id} value={f.id} className="text-xs">
                {f.name}
                {f.custom && <span className="ml-2 text-[10px] uppercase tracking-wider text-muted-foreground">custom</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {unassigned.length === 0 && availableFields.length === 0 && (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      )}
    </div>
  );
}

interface JiraProjectConfigModalProps {
  project: JiraProject | null;
  open: boolean;
  onClose: () => void;
}


type Tab = 'rules' | 'members' | 'preview';

export function JiraProjectConfigModal({ project, open, onClose }: JiraProjectConfigModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('rules');

  const { data: config, isLoading: configLoading } = useJiraProjectConfig(project?.projectKey || '');
  const { data: meta, isLoading: metaLoading, refetch: fetchMeta } = useJiraProjectMeta(
    project?.projectKey || '',
    open && !!project?.projectKey,
  );
  const { data: members = [], isLoading: membersLoading } = useProjectMembers(project?.projectKey || '', open && !!project?.projectKey);
  const { data: allUsers = [], isLoading: usersLoading, isError: usersFailed } = useAllUsers(open);
  const saveConfigMutation = useSaveProjectConfig();
  const addMemberMutation = useAddProjectMember(project?.projectKey || '');
  const removeMemberMutation = useRemoveProjectMember(project?.projectKey || '');

  const memberUserIds = new Set(members.map((m) => m.userId));

  const [localIssueTypes, setLocalIssueTypes] = useState<string[]>([]);
  const [localStatuses, setLocalStatuses] = useState<string[]>([]);
  const [localSyncMode, setLocalSyncMode] = useState<'auto' | 'manual'>('manual');
  const [localFieldsToExtract, setLocalFieldsToExtract] = useState<FieldAssignment[]>([]);
  const [localConditions, setLocalConditions] = useState<SkipCondition[]>([]);

  // Copy the saved config into the form each time the drawer opens or the config changes
  const source = open ? config : undefined;
  const [seededFrom, setSeededFrom] = useState<typeof source>(undefined);
  if (source !== seededFrom) {
    setSeededFrom(source);
    if (source) {
      setLocalIssueTypes(source.allowedIssueTypes || []);
      setLocalStatuses(source.triggerStatuses || []);
      setLocalSyncMode(source.syncMode || 'manual');
      setLocalFieldsToExtract(source.fieldsToExtract || []);
      setLocalConditions((source.conditions || []).map((c, i) => ({ ...c, id: c.id || `saved-${i}` })));
    }
  }

  // Reset tab when drawer closes — using a ref to avoid calling setState during render
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => setActiveTab('rules'), 150);
      return () => clearTimeout(t);
    }
  }, [open]);

  const addCondition = () =>
    setLocalConditions((prev) => [...prev, { id: crypto.randomUUID(), field: 'acceptanceCriteria', operator: 'isEmpty' }]);

  const removeCondition = (i: number) =>
    setLocalConditions((prev) => prev.filter((_, idx) => idx !== i));

  const updateCondition = (i: number, patch: Partial<SkipCondition>) =>
    setLocalConditions((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)),
    );

  const handleSave = () => {
    if (!project) return;
    saveConfigMutation.mutate(
      {
        key: project.projectKey,
        payload: {
          issueTypes: localIssueTypes,
          statusTriggers: localStatuses,
          syncMode: localSyncMode,
          fieldsToExtract: localFieldsToExtract,
          conditions: localConditions,
        },
      },
      {
        onSuccess: () => {
          toast.success('Configuration saved');
          onClose();
        },
      },
    );
  };

  const handleRefreshOptions = async () => {
    toast.promise(fetchMeta({ throwOnError: true }), {
      loading: 'Loading options from Jira...',
      success: 'Options loaded successfully',
      error: 'Failed to load from Jira',
    });
  };

  // Provide nameFor to the Preview tab using meta fields (or empty array when meta hasn't loaded)
  const nameFor = (id: string) => resolveFieldName(id, (meta?.fields ?? []) as { id: string; name: string }[]);

  if (!project) return null;

  return (
    <Sheet open={open} onOpenChange={(val) => !val && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[540px] md:w-[620px] sm:max-w-none border-l border-border bg-background p-0 flex flex-col shadow-2xl" hideCloseButton>
        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as Tab)} className="flex flex-1 flex-col overflow-hidden">
          {/* ── Sticky Header ── */}
          <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
            {/* Row 1: Title + Close */}
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-blue-500/10 text-blue-500 rounded-md">
                  <Zap className="w-4 h-4" />
                </span>
                <SheetTitle className="text-sm font-semibold text-foreground">
                  {project.projectName}
                </SheetTitle>
              </div>

              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                onClick={onClose}
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Row 2: Key badge + description */}
            <div className="flex items-center justify-between px-5 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold bg-muted px-2 py-0.5 rounded">
                  {project.projectKey}
                </span>
                <IconButton
                  label="Copy project key"
                  onClick={() => {
                    navigator.clipboard.writeText(project.projectKey);
                    toast.success('Project key copied');
                  }}
                  className="h-7 w-7"
                >
                  <Copy className="h-3.5 w-3.5" />
                </IconButton>
              </div>

              <p className="text-xs text-muted-foreground">
                Configure sync rules and team access
              </p>
            </div>

            {/* Row 3: Tabs */}
            <TabsList className="mx-5 mb-0 h-auto gap-4 rounded-none border-b-0 bg-transparent p-0">
              <TabsTrigger
                value="rules"
                className="rounded-none border-b-2 border-transparent px-0 pb-2 pt-0 text-sm font-medium data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                <span className="flex items-center gap-1.5">
                  <Settings2 className="w-3.5 h-3.5" /> Sync Rules
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="members"
                className="rounded-none border-b-2 border-transparent px-0 pb-2 pt-0 text-sm font-medium data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Team Access
                  {members.length > 0 && (
                    <span className="bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-blue-500/20">
                      {members.length}
                    </span>
                  )}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="preview"
                className="rounded-none border-b-2 border-transparent px-0 pb-2 pt-0 text-sm font-medium data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" /> Preview Prompt
                </span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* ── Sync Rules Tab ─────────────────────────────── */}
          <TabsContent value="rules" className="flex-1 overflow-y-auto px-5 py-5 space-y-6 mt-0">
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={handleRefreshOptions} disabled={metaLoading} className="text-xs h-8">
                <RefreshCw className={cn('w-3 h-3 mr-2', metaLoading && 'animate-spin')} />
                Load from Jira
              </Button>
            </div>

            {configLoading ? (
              <div className="h-40 flex items-center justify-center text-muted-foreground text-sm">Loading config...</div>
            ) : (
              <div className="space-y-6">
                <div className="space-y-3">
                  <SectionHeading>1. Monitored Issue Types</SectionHeading>
                  <p className="text-xs text-muted-foreground">Select which issue types to synchronize. Leave empty to sync all types.</p>
                  <MultiSelectCombobox
                    options={(meta?.issueTypes || []).map((t) => t.name)}
                    selected={localIssueTypes}
                    onChange={setLocalIssueTypes}
                    label="Monitored issue types"
                    placeholder="Select issue types..."
                    emptyText={meta ? 'No issue types found.' : 'Click "Load from Jira" to populate options.'}
                  />
                </div>

                <div className="space-y-3">
                  <SectionHeading>2. Status Triggers</SectionHeading>
                  <p className="text-xs text-muted-foreground">
                    Select statuses that will trigger test case auto-generation (e.g. "Ready for QA").
                    <span className="block mt-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                      Applied to both incremental polls and full syncs. Leave empty to process tickets in any status.
                    </span>
                  </p>
                  <MultiSelectCombobox
                    options={(meta?.statuses || []).map((s) => s.name)}
                    selected={localStatuses}
                    onChange={setLocalStatuses}
                    label="Status triggers"
                    placeholder="Select status triggers..."
                    emptyText={meta ? 'No statuses found.' : 'Click "Load from Jira" to populate options.'}
                  />
                  <div className="mt-3 flex items-center space-x-3 p-3 bg-muted/30 border border-border rounded-lg">
                    <Checkbox
                      id="auto-sync"
                      checked={localSyncMode === 'auto'}
                      onCheckedChange={(checked) => setLocalSyncMode(checked ? 'auto' : 'manual')}
                    />
                    <div className="grid gap-1 leading-none">
                      <label htmlFor="auto-sync" className="text-xs font-semibold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-foreground">
                        Process tickets automatically
                      </label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        After each sync, AI reads and scores the waiting tickets, and writes test cases for the good ones. This uses the AI budget.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <SectionHeading>3. Field Extraction</SectionHeading>
                  <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-3 rounded-lg text-xs leading-relaxed">
                    <p>Assign a role to each field sent to the LLM. <strong>Primary</strong> fields drive extraction; <strong>Context</strong> fields provide supplementary information; <strong>Excluded</strong> fields are omitted entirely.</p>
                  </div>

                  {/* Add field row */}
                  <FieldAssignmentPicker
                    availableFields={(meta?.fields || []).map((f) => ({ id: f.id, name: f.name, custom: f.custom }))}
                    assignments={localFieldsToExtract}
                    onChange={setLocalFieldsToExtract}
                    emptyText={meta ? 'No fields available.' : 'Click "Load from Jira" to populate options.'}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <SectionHeading>4. Skip Conditions</SectionHeading>
                      <p className="text-[11px] text-muted-foreground -mt-2">Generation is skipped when ANY condition matches.</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={addCondition} className="text-xs h-7 px-2.5">
                      <Plus className="w-3 h-3 mr-1" /> Add Rule
                    </Button>
                  </div>

                  {localConditions.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4 border border-dashed border-border rounded-lg">
                      No skip rules — all tickets matching the trigger status will be processed.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {localConditions.map((cond, i) => (
                        <div key={cond.id || i} className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-muted/20">
                          <Select
                            value={cond.field}
                            onValueChange={(v) => updateCondition(i, { field: v, value: undefined })}
                          >
                            <SelectTrigger aria-label={`Field of skip rule ${i + 1}`} className="h-7 text-xs w-44 flex-shrink-0">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {CONDITIONABLE_FIELDS.map((f) => (
                                <SelectItem key={f.id} value={f.id} className="text-xs">{f.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <Select
                            value={cond.operator}
                            onValueChange={(v) => updateCondition(i, { operator: v as ConditionOperator, value: undefined })}
                          >
                            <SelectTrigger aria-label={`Condition of skip rule ${i + 1}`} className="h-7 text-xs w-36 flex-shrink-0">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {OPERATORS.map((op) => (
                                <SelectItem key={op.value} value={op.value} className="text-xs">{op.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          {needsValue(cond.operator) && (
                            <Input
                              className="h-7 text-xs flex-1"
                              aria-label={`Value of skip rule ${i + 1}`}
                              placeholder="value..."
                              value={cond.value ?? ''}
                              onChange={(e) => updateCondition(i, { value: e.target.value })}
                            />
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-red-500"
                            aria-label={`Remove skip rule ${i + 1}`}
                            onClick={() => removeCondition(i)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          {/* ── Team Access Tab ────────────────────────────── */}
          <TabsContent value="members" className="flex-1 overflow-y-auto px-5 py-5 space-y-6 mt-0">
            {/* Access model explanation */}
            <div className="p-3 rounded-lg border border-blue-500/20 bg-blue-500/5 text-xs space-y-1">
              <p className="font-semibold text-foreground">How project access works</p>
              <ul className="text-muted-foreground space-y-0.5 list-disc list-inside">
                <li><span className="font-medium text-foreground">Admins &amp; QA Leads</span> — always see all projects. No assignment needed.</li>
                <li><span className="font-medium text-foreground">QA Testers &amp; Viewers</span> — see only the projects they are explicitly assigned to below.</li>
              </ul>
            </div>

            {/* Implicit access — admins and qa_leads */}
            {!usersLoading && allUsers.filter((u) => u.role === 'admin' || u.role === 'qa_lead').length > 0 && (
              <div className="space-y-2">
                <SectionHeading>Always Have Access</SectionHeading>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {allUsers
                    .filter((u) => u.role === 'admin' || u.role === 'qa_lead')
                    .map((user) => (
                      <div key={user.id} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-border bg-muted/10">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{user.name || user.email}</p>
                          <p className="text-[11px] text-muted-foreground">{user.email}</p>
                        </div>
                        <span className={cn(
                          'text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider border',
                          user.role === 'admin'
                            ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                            : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
                        )}>
                          {user.role === 'admin' ? 'Admin' : 'QA Lead'}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Restricted members — qa_testers and viewers */}
            <div className="space-y-2">
              <div>
                <SectionHeading>Project-Restricted Members</SectionHeading>
                <p className="text-[11px] text-muted-foreground -mt-2">QA Testers / Viewers assigned to this project only.</p>
              </div>
              {membersLoading ? (
                <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
                  Loading members…
                </p>
              ) : members.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
                  No restricted members — add QA Testers or Viewers below to limit their access to this project.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {members.map((member) => {
                    const user = allUsers.find((u) => u.id === member.userId);
                    const displayName = user?.name || user?.email || member.userId;
                    return (
                      <div key={member.userId} className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-muted/20">
                        <div>
                          <p className="text-xs font-semibold text-foreground">{displayName}</p>
                          <p className="text-[11px] text-muted-foreground">{user?.email || member.userId}</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-red-500 hover:text-red-600 hover:bg-red-500/10 px-2"
                          onClick={() => removeMemberMutation.mutate(member.userId)}
                          disabled={removeMemberMutation.isPending}
                        >
                          <UserMinus className="w-3.5 h-3.5 mr-1" /> Remove
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add members */}
            <div className="space-y-2">
              <SectionHeading>Add Members</SectionHeading>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {usersLoading ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">Loading users…</p>
                ) : usersFailed ? (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400 py-4 text-center">
                    Could not load users. Close this panel and try again.
                  </p>
                ) : (() => {
                  const eligible = allUsers.filter((u) => !memberUserIds.has(u.id) && u.role !== 'admin' && u.role !== 'qa_lead');
                  const hasAssignableUsers = allUsers.some((u) => u.role !== 'admin' && u.role !== 'qa_lead');
                  if (eligible.length === 0) {
                    return (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        {hasAssignableUsers
                          ? 'All QA Testers and Viewers are already assigned to this project.'
                          : 'No QA Tester or Viewer accounts exist yet. Create one in User Management to restrict project access.'}
                      </p>
                    );
                  }
                  return eligible.map((user) => (
                    <div key={user.id} className="flex items-center justify-between p-2.5 rounded-lg border border-border hover:bg-muted/30">
                      <div>
                        <p className="text-xs font-semibold text-foreground">{user.name || user.email}</p>
                        <p className="text-[11px] text-muted-foreground">{user.email} · {user.role}</p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900 px-2.5"
                        onClick={() => addMemberMutation.mutate(user.id)}
                        disabled={addMemberMutation.isPending}
                      >
                        <UserPlus className="w-3.5 h-3.5 mr-1" /> Add
                      </Button>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </TabsContent>

          {/* ── Preview Prompt Tab ─────────────────────────── */}
          <TabsContent value="preview" className="flex-1 overflow-y-auto px-5 py-5 space-y-5 mt-0">
            <ErrorBoundary>
              <PromptPreviewTab
                projectKey={project.projectKey}
                assignments={localFieldsToExtract}
                nameFor={nameFor}
              />
            </ErrorBoundary>
          </TabsContent>

          {/* ── Sticky Footer ── */}
          <div className="sticky bottom-0 z-10 border-t bg-background px-5 py-3 shrink-0 flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} className="text-muted-foreground hover:text-foreground">
              Cancel
            </Button>
            {activeTab === 'rules' ? (
              <Button size="sm" onClick={handleSave} disabled={saveConfigMutation.isPending}>
                <Save className="mr-1.5 h-4 w-4" />
                {saveConfigMutation.isPending ? 'Saving...' : 'Save Configuration'}
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={onClose}>
                Done
              </Button>
            )}
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

