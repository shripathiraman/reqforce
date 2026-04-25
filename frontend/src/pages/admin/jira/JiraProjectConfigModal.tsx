import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { MultiSelectCombobox } from '@/components/ui/multi-select-combobox';
import { Checkbox } from '@/components/ui/checkbox';
import { RefreshCw, Save, Zap, Users, Settings2, UserPlus, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { useJiraProjectConfig, useJiraProjectMeta, useProjectMembers } from '@/hooks/useJira';
import { useSaveProjectConfig, useAddProjectMember, useRemoveProjectMember } from '@/hooks/useJiraMutations';
import { useUsers } from '@/hooks/useUsers';
import type { JiraProject } from '@/types/jira.types';

interface JiraProjectConfigModalProps {
  project: JiraProject | null;
  open: boolean;
  onClose: () => void;
}

const EXTRACTABLE_FIELDS = [
  { id: 'summary', label: 'Summary' },
  { id: 'description', label: 'Description' },
  { id: 'acceptanceCriteria', label: 'Acceptance Criteria' },
  { id: 'comments', label: 'Comments' },
];

type Tab = 'rules' | 'members';

export function JiraProjectConfigModal({ project, open, onClose }: JiraProjectConfigModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('rules');

  const { data: config, isLoading: configLoading } = useJiraProjectConfig(project?.projectKey || '');
  const { data: meta, isLoading: metaLoading, refetch: fetchMeta } = useJiraProjectMeta(
    project?.projectKey || '',
    open && !!project?.projectKey,
  );
  const { data: members = [] } = useProjectMembers(project?.projectKey || '', open && !!project?.projectKey);
  const { data: usersData } = useUsers();
  const saveConfigMutation = useSaveProjectConfig();
  const addMemberMutation = useAddProjectMember(project?.projectKey || '');
  const removeMemberMutation = useRemoveProjectMember(project?.projectKey || '');

  const allUsers = usersData?.data ?? [];
  const memberUserIds = new Set(members.map((m) => m.userId));

  const [localIssueTypes, setLocalIssueTypes] = useState<string[]>([]);
  const [localStatuses, setLocalStatuses] = useState<string[]>([]);
  const [localSyncMode, setLocalSyncMode] = useState<'auto' | 'manual'>('manual');
  const [localFieldsToExtract, setLocalFieldsToExtract] = useState<string[]>([]);

  useEffect(() => {
    if (open && config) {
      setLocalIssueTypes(config.allowedIssueTypes || []);
      setLocalStatuses(config.triggerStatuses || []);
      setLocalSyncMode(config.syncMode || 'manual');
      setLocalFieldsToExtract(config.fieldsToExtract || []);
    }
  }, [open, config]);

  // Reset tab when drawer closes — using a ref to avoid calling setState during render
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => setActiveTab('rules'), 150);
      return () => clearTimeout(t);
    }
  }, [open]);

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
    toast.promise(fetchMeta(), {
      loading: 'Loading options from Jira...',
      success: 'Options loaded successfully',
      error: 'Failed to load from Jira',
    });
  };

  const toggleField = (fieldId: string) => {
    setLocalFieldsToExtract((prev) =>
      prev.includes(fieldId) ? prev.filter((id) => id !== fieldId) : [...prev, fieldId],
    );
  };

  if (!project) return null;

  return (
    <Sheet open={open} onOpenChange={(val) => !val && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[540px] md:w-[620px] sm:max-w-none border-l border-border bg-background p-0 flex flex-col shadow-2xl">
        <SheetHeader className="p-6 border-b border-border bg-muted/20">
          <SheetTitle className="text-xl font-semibold text-foreground flex items-center gap-3">
            <span className="p-2 bg-blue-500/10 text-blue-500 rounded-md">
              <Zap className="w-5 h-5" />
            </span>
            {project.projectName}
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{project.projectKey}</span>
          </SheetTitle>
          <SheetDescription className="text-muted-foreground mt-2">
            Configure sync rules and team access for this project.
          </SheetDescription>

          {/* Tabs */}
          <div className="flex gap-1 mt-4 border-b border-border -mb-6 pb-0">
            <button
              onClick={() => setActiveTab('rules')}
              className={cn(
                'flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors',
                activeTab === 'rules'
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <Settings2 className="w-3.5 h-3.5" /> Sync Rules
            </button>
            <button
              onClick={() => setActiveTab('members')}
              className={cn(
                'flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors',
                activeTab === 'members'
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <Users className="w-3.5 h-3.5" /> Team Access
              {members.length > 0 && (
                <span className="bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {members.length}
                </span>
              )}
            </button>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">

          {/* ── Sync Rules Tab ─────────────────────────────── */}
          {activeTab === 'rules' && (
            <>
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={handleRefreshOptions} disabled={metaLoading} className="text-xs h-8">
                  <RefreshCw className={cn('w-3 h-3 mr-2', metaLoading && 'animate-spin')} />
                  Load from Jira
                </Button>
              </div>

              {configLoading ? (
                <div className="h-40 flex items-center justify-center text-muted-foreground">Loading config...</div>
              ) : (
                <div className="space-y-8">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">1. Monitored Issue Types</h3>
                    <p className="text-sm text-muted-foreground">Select which issue types to synchronize. Leave empty to sync all types.</p>
                    <MultiSelectCombobox
                      options={(meta?.issueTypes || []).map((t) => t.name)}
                      selected={localIssueTypes}
                      onChange={setLocalIssueTypes}
                      placeholder="Select issue types..."
                      emptyText={meta ? 'No issue types found.' : 'Click "Load from Jira" to populate options.'}
                    />
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">2. Status Triggers</h3>
                    <p className="text-sm text-muted-foreground">Select statuses that will trigger test case auto-generation (e.g. "Ready for QA").</p>
                    <MultiSelectCombobox
                      options={(meta?.statuses || []).map((s) => s.name)}
                      selected={localStatuses}
                      onChange={setLocalStatuses}
                      placeholder="Select status triggers..."
                      emptyText={meta ? 'No statuses found.' : 'Click "Load from Jira" to populate options.'}
                    />
                    <div className="mt-4 flex items-center space-x-3 p-4 bg-muted/30 border border-border rounded-lg">
                      <Checkbox
                        id="auto-sync"
                        checked={localSyncMode === 'auto'}
                        onCheckedChange={(checked) => setLocalSyncMode(checked ? 'auto' : 'manual')}
                      />
                      <div className="grid gap-1.5 leading-none">
                        <label htmlFor="auto-sync" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-foreground">
                          Enable Auto-Generation
                        </label>
                        <p className="text-xs text-muted-foreground">
                          Automatically generate test cases when a ticket enters a trigger status.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">3. Field Extraction</h3>
                    <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 p-4 rounded-lg text-sm mb-4">
                      <p>Only selected fields are sent to the LLM engine. This controls cost and minimizes data exposure.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {EXTRACTABLE_FIELDS.map((field) => (
                        <div
                          key={field.id}
                          className={cn(
                            'flex items-center space-x-3 p-4 rounded-lg border transition-colors cursor-pointer',
                            localFieldsToExtract.includes(field.id)
                              ? 'bg-blue-500/5 border-blue-500/30'
                              : 'bg-background border-border hover:bg-muted/50',
                          )}
                          onClick={() => toggleField(field.id)}
                        >
                          <Checkbox
                            id={field.id}
                            checked={localFieldsToExtract.includes(field.id)}
                            onCheckedChange={() => toggleField(field.id)}
                            className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                          />
                          <label htmlFor={field.id} className="text-sm font-medium text-foreground cursor-pointer flex-1">
                            {field.label}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── Team Access Tab ────────────────────────────── */}
          {activeTab === 'members' && (
            <div className="space-y-6">
              <div>
                <p className="text-sm text-muted-foreground">
                  Admins and QA Leads have access to all projects. Assign QA Testers and Viewers here to restrict their ticket visibility to this project only.
                </p>
              </div>

              {/* Current members */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Current Members</h3>
                {members.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
                    No members assigned — all users with access to this server can see tickets.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {members.map((member) => {
                      const user = allUsers.find((u) => u.id === member.userId);
                      return (
                        <div key={member.userId} className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/20">
                          <div>
                            <p className="text-sm font-medium text-foreground">{user?.name || member.userId}</p>
                            <p className="text-xs text-muted-foreground">{user?.email || ''}</p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-red-500 hover:text-red-600 hover:bg-red-500/10"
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
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Add Members</h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {allUsers
                    .filter((u) => !memberUserIds.has(u.id) && u.role !== 'admin' && u.role !== 'qa_lead')
                    .map((user) => (
                      <div key={user.id} className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/30">
                        <div>
                          <p className="text-sm font-medium text-foreground">{user.name}</p>
                          <p className="text-xs text-muted-foreground">{user.email} · {user.role}</p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900"
                          onClick={() => addMemberMutation.mutate(user.id)}
                          disabled={addMemberMutation.isPending}
                        >
                          <UserPlus className="w-3.5 h-3.5 mr-1" /> Add
                        </Button>
                      </div>
                    ))}
                  {allUsers.filter((u) => !memberUserIds.has(u.id) && u.role !== 'admin' && u.role !== 'qa_lead').length === 0 && (
                    <p className="text-sm text-muted-foreground py-4 text-center">All eligible users are already members.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <SheetFooter className="p-6 border-t border-border bg-muted/20 flex justify-between items-center sm:justify-between">
          <Button variant="ghost" onClick={onClose} className="text-muted-foreground hover:text-foreground">
            Cancel
          </Button>
          {activeTab === 'rules' && (
            <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={handleSave} disabled={saveConfigMutation.isPending}>
              {saveConfigMutation.isPending ? 'Saving...' : 'Save Configuration'}
              {!saveConfigMutation.isPending && <Save className="w-4 h-4 ml-2" />}
            </Button>
          )}
          {activeTab === 'members' && (
            <Button variant="outline" onClick={onClose}>
              Done
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
