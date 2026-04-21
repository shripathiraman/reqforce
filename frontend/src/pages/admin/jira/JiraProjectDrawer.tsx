import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { MultiSelectCombobox } from '@/components/ui/multi-select-combobox';
import {
  Loader2,
  Trash2,
  CheckCircle2,
  Zap,
  Save,
  RefreshCw,
  AlertCircle,
  Copy,
  Power,
  Edit2,
  ChevronUp,
  ChevronDown,
  X,
  ExternalLink,
} from 'lucide-react';
import { formatRelative } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { getErrorMessage } from '@/utils/http';
import {
  useJiraProjectConfig,
  useJiraProjectMeta,
  useJiraWebhooks,
} from '@/hooks/useJira';
import {
  useSaveProjectConfig,
  useSyncProject,
  useRegisterWebhook,
  useUpdateWebhook,
  useDeleteWebhook,
  useRemoveProject,
  useUpdateProject,
} from '@/hooks/useJiraMutations';
import type { JiraProject, JiraWebhookEvent } from '@/types/jira.types';

interface JiraProjectDrawerProps {
  project: JiraProject | null;
  open: boolean;
  onClose: () => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

const WEBHOOK_EVENTS: { value: JiraWebhookEvent; label: string }[] = [
  { value: 'jira:issue_created', label: 'Issue Created' },
  { value: 'jira:issue_updated', label: 'Issue Updated' },
  { value: 'jira:issue_deleted', label: 'Issue Deleted' },
  { value: 'jira:sprint_started', label: 'Sprint Started' },
  { value: 'jira:sprint_closed', label: 'Sprint Closed' },
];

export function JiraProjectDrawer({
  project,
  open,
  onClose,
  onNavigate,
  hasPrev = false,
  hasNext = false,
}: JiraProjectDrawerProps) {
  // Queries
  const { data: config, isLoading: configLoading } = useJiraProjectConfig(project?.projectKey || '');
  const { data: meta, isLoading: metaLoading, error: metaError } = useJiraProjectMeta(
    project?.projectKey || '',
    open && !!project?.projectKey,
  );
  const { data: allWebhooks } = useJiraWebhooks();
  const projectWebhooks = allWebhooks?.filter((w) => w.projectKey === project?.projectKey) || [];

  // Mutations
  const saveConfigMutation = useSaveProjectConfig();
  const syncProjectMutation = useSyncProject();
  const removeProjectMutation = useRemoveProject();
  const registerWebhookMutation = useRegisterWebhook();
  const updateWebhookMutation = useUpdateWebhook();
  const deleteWebhookMutation = useDeleteWebhook();
  const updateProjectMutation = useUpdateProject();

  // Local State for Form
  const [localIssueTypes, setLocalIssueTypes] = useState<string[]>([]);
  const [localStatuses, setLocalStatuses] = useState<string[]>([]);
  const [localAutoGenerate, setLocalAutoGenerate] = useState<boolean>(false);

  // Editable Project Details State
  const [isEditingProject, setIsEditingProject] = useState(false);
  const [localProjectName, setLocalProjectName] = useState('');
  const [localProjectKey, setLocalProjectKey] = useState('');
  const [localJiraUrl, setLocalJiraUrl] = useState('');

  // Sync local state when drawer opens or project / config change
  useEffect(() => {
    if (open && project) {
      setLocalProjectName(project.projectName || '');
      setLocalProjectKey(project.projectKey || '');
      setLocalJiraUrl(project.jiraUrl || '');
      setIsEditingProject(false);
    }
    if (open && config) {
      setLocalIssueTypes(config.allowedIssueTypes || []);
      setLocalStatuses(config.triggerStatuses || []);
      setLocalAutoGenerate(config.autoGenerate || false);
    }
  }, [config, open, project]);

  // Webhook Registration State
  const [webhookName, setWebhookName] = useState('');
  const [webhookEvents, setWebhookEvents] = useState<JiraWebhookEvent[]>([
    'jira:issue_created',
    'jira:issue_updated',
  ]);

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [now] = useState(() => Date.now());

  // Reset drawer state when closing
  const handleClose = () => {
    setConfirmRemove(false);
    setWebhookName('');
    onClose();
  };

  const handleSaveProjectDetails = () => {
    if (!project) return;
    updateProjectMutation.mutate(
      {
        id: project.id,
        payload: {
          projectName: localProjectName,
          projectKey: localProjectKey,
          jiraUrl: localJiraUrl,
        },
      },
      { onSuccess: () => setIsEditingProject(false) },
    );
  };

  const handleToggleWebhookEvent = (event: JiraWebhookEvent) => {
    setWebhookEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event],
    );
  };

  const handleSaveConfig = () => {
    if (!project) return;
    const configKey = localProjectKey || project.projectKey;
    saveConfigMutation.mutate(
      {
        key: configKey,
        payload: {
          allowedIssueTypes: localIssueTypes,
          triggerStatuses: localStatuses,
          autoGenerate: localAutoGenerate,
        },
      },
      {
        onSuccess: () => toast.success(`Configuration saved for ${configKey}`),
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to save configuration')),
      },
    );
  };

  const handleSyncNow = () => {
    if (!project) return;
    syncProjectMutation.mutate(project.projectKey, {
      onSuccess: (r) => {
        if (r.errors.length > 0) {
          toast.error(`Sync failed: ${r.errors[0].error}`);
        } else {
          toast.success(`Synced ${r.synced} ticket(s) from ${project.projectKey}`);
        }
      },
      onError: (err) => toast.error(getErrorMessage(err, 'Sync failed')),
    });
  };

  const handleRemoveProject = () => {
    if (!project) return;
    removeProjectMutation.mutate(project.id, {
      onSuccess: () => {
        toast.success(`Removed ${project.projectKey} from monitoring`);
        handleClose();
      },
      onError: (err) => toast.error(getErrorMessage(err, 'Failed to remove project')),
    });
  };

  const handleRegisterWebhook = () => {
    if (!project || !webhookName.trim()) return;
    registerWebhookMutation.mutate(
      { name: webhookName, events: webhookEvents, projectKey: project.projectKey },
      {
        onSuccess: () => {
          toast.success('Webhook registered successfully');
          setWebhookName('');
        },
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to register webhook')),
      },
    );
  };

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    toast.success('Callback URL copied');
  };

  const isLoading = configLoading || metaLoading;
  const projectData = project as unknown as { lastSyncedAt?: string } | null;
  const lastSyncedAt = projectData?.lastSyncedAt || project?.updatedAt;
  const isStale = lastSyncedAt ? now - new Date(lastSyncedAt).getTime() > 86_400_000 : true;
  const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://app.reqforge.com';
  const callbackUrl = `${appBaseUrl}/api/v1/webhooks/jira`;

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      {/* 
        Override the sheet variant width by adding !max-w-[520px].
        The variant sets sm:max-w-sm which would otherwise win.
      */}
      <SheetContent
        side="right"
        className="w-full !max-w-[520px] p-0 flex flex-col overflow-hidden bg-background border-l shadow-2xl"
      >
        {/* Title + Description are always rendered so Radix a11y is satisfied */}
        <SheetHeader className="sr-only">
          <SheetTitle>{project?.projectName ?? 'Project Configuration'}</SheetTitle>
          <SheetDescription>
            Configure sync rules, webhooks, and settings for{' '}
            {project?.projectKey ?? 'this Jira project'}.
          </SheetDescription>
        </SheetHeader>

        {project ? (
          <div className="flex flex-col h-full overflow-hidden">
            {/* ── STANDARD HEADER ROW 1 ─────────────────────────── */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasPrev || !onNavigate}
                    onClick={() => hasPrev && onNavigate && onNavigate('prev')}
                    title="Previous record"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasNext || !onNavigate}
                    onClick={() => hasNext && onNavigate && onNavigate('next')}
                    title="Next record"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mx-auto text-sm font-bold text-foreground">
                  Jira Configuration Detail
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={handleClose}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* ── STANDARD HEADER ROW 2 ─────────────────────────── */}
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="flex items-center gap-2 overflow-hidden">
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400 shrink-0">
                    {project.projectKey}
                  </span>
                  {!isEditingProject && (
                    <div className="flex items-center gap-2 truncate">
                      <span className={cn('h-2 w-2 rounded-full', lastSyncedAt && !isStale ? 'bg-emerald-500' : 'bg-amber-500')} />
                      <span className="text-[10px] font-medium text-muted-foreground truncate">
                        {isStale ? 'Sync Required' : 'Up to date'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!isEditingProject && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:bg-muted"
                      onClick={() => setIsEditingProject(true)}
                      title="Edit project details"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {project.jiraUrl && !isEditingProject && (
                    <a
                      href={project.jiraUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground"
                      title="Open in Jira"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* Title / Edit Area */}
              <div className="px-6 pb-4">
                {!isEditingProject ? (
                  <p className="text-sm font-semibold leading-snug text-center text-foreground truncate">
                    {project.projectName}
                  </p>
                ) : (
                  <div className="space-y-3 bg-muted/30 p-3 rounded-lg border border-dashed">
                    <div className="grid grid-cols-4 gap-2">
                      <Input
                        value={localProjectKey}
                        onChange={(e) => setLocalProjectKey(e.target.value)}
                        className="col-span-1 text-xs font-bold h-8"
                        placeholder="Key"
                      />
                      <Input
                        value={localProjectName}
                        onChange={(e) => setLocalProjectName(e.target.value)}
                        className="col-span-3 text-sm font-bold h-8"
                        placeholder="Project Name"
                      />
                    </div>
                    <Input
                      value={localJiraUrl}
                      onChange={(e) => setLocalJiraUrl(e.target.value)}
                      className="text-xs h-8"
                      placeholder="https://your-domain.atlassian.net"
                    />
                    <div className="flex gap-2 justify-end">
                      <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setIsEditingProject(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" className="h-7 text-[11px]" onClick={handleSaveProjectDetails} disabled={updateProjectMutation.isPending}>
                        {updateProjectMutation.isPending && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                        Save Changes
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── SCROLLABLE BODY ─────────────────────────────────── */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8">

              {/* SECTION 1 – SYNC RULES */}
              <section className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold tracking-tight">Sync Rules</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Configure which tickets are extracted from this project.
                  </p>
                </div>

                {/* Extract These Issue Types */}
                <div className="space-y-3 p-4 rounded-xl border bg-card shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                      Extract These Issue Types
                    </label>
                    <span className="text-[11px] text-muted-foreground font-medium bg-muted px-2 py-0.5 rounded-full">
                      {localIssueTypes.length === 0 ? 'All types' : `${localIssueTypes.length} selected`}
                    </span>
                  </div>

                  {metaError && !isLoading && (
                    <div className="text-sm text-destructive border border-destructive/20 bg-destructive/10 p-3 rounded-md flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <p>Could not load issue types. Check your Jira token in My Profile.</p>
                    </div>
                  )}

                  <MultiSelectCombobox
                    options={meta?.issueTypes?.map((t) => t.name) ?? []}
                    selected={localIssueTypes}
                    onChange={setLocalIssueTypes}
                    placeholder="Select issue types…"
                    emptyText="No issue types found."
                    isLoading={isLoading}
                    allowCustom
                  />
                  <p className="text-xs text-muted-foreground italic">
                    Leave empty to sync all issue types. Type &amp; press Enter to add a custom type.
                  </p>
                </div>

                {/* Generate When Status Is */}
                <div className="space-y-3 p-4 rounded-xl border bg-card shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                      Generate When Status Is
                    </label>
                    <span className="text-[11px] text-muted-foreground font-medium bg-muted px-2 py-0.5 rounded-full">
                      {localStatuses.length === 0 ? 'All statuses' : `${localStatuses.length} selected`}
                    </span>
                  </div>

                  {metaError && !isLoading && (
                    <div className="text-sm text-destructive border border-destructive/20 bg-destructive/10 p-3 rounded-md flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <p>Could not load statuses. Check your Jira token in My Profile.</p>
                    </div>
                  )}

                  <MultiSelectCombobox
                    options={meta?.statuses?.map((s) => s.name) ?? []}
                    selected={localStatuses}
                    onChange={setLocalStatuses}
                    placeholder="Select statuses…"
                    emptyText="No statuses found."
                    isLoading={isLoading}
                    allowCustom
                  />
                  <p className="text-xs text-muted-foreground italic">
                    Leave empty to trigger on any status. Type &amp; press Enter to add a custom status.
                  </p>
                </div>
              </section>

              {/* SECTION 2 – AUTO-GENERATION */}
              <section>
                <h3 className="text-lg font-semibold tracking-tight mb-4">Automation</h3>
                <div className="flex items-center justify-between rounded-xl border bg-card p-5 shadow-sm">
                  <div className="flex items-center gap-4">
                    <div
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors',
                        localAutoGenerate
                          ? 'bg-violet-100 text-violet-600 dark:bg-violet-500/20'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <Zap className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">Auto-Generate Test Cases</p>
                      <p className="text-xs text-muted-foreground mt-0.5 max-w-[240px]">
                        When a matching ticket arrives via webhook, automatically queue for generation.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={localAutoGenerate}
                    onClick={() => setLocalAutoGenerate(!localAutoGenerate)}
                    className={cn(
                      'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                      localAutoGenerate ? 'bg-violet-600' : 'bg-input',
                    )}
                  >
                    <span
                      className={cn(
                        'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-lg ring-0 transition-transform',
                        localAutoGenerate ? 'translate-x-[22px]' : 'translate-x-1',
                      )}
                    />
                  </button>
                </div>
              </section>

              {/* SECTION 3 – SAVE / SYNC */}
              <section className="flex items-center gap-3">
                <Button onClick={handleSaveConfig} disabled={saveConfigMutation.isPending} className="flex-1">
                  {saveConfigMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  Save Configuration
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleSyncNow}
                  disabled={syncProjectMutation.isPending}
                  className="flex-1"
                >
                  {syncProjectMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-4 w-4" />
                  )}
                  Sync Now
                </Button>
              </section>

              <Separator />

              {/* SECTION 4 – WEBHOOKS */}
              <section className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold tracking-tight">Webhooks</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Jira webhooks for this project. Real-time ticket updates trigger sync automatically.
                  </p>
                </div>

                {/* Callback URL */}
                <div className="space-y-2 p-4 rounded-xl border bg-muted/30">
                  <label className="text-xs font-semibold text-foreground">Callback URL</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 truncate bg-background border px-3 py-2 rounded-md text-xs font-mono text-muted-foreground">
                      {callbackUrl}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyUrl(callbackUrl)}
                      className="shrink-0 h-9 px-3"
                    >
                      <Copy className="h-4 w-4 mr-1.5" /> Copy
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Paste this URL into Jira → Settings → System → WebHooks
                  </p>
                </div>

                {/* Register New Webhook */}
                <div className="space-y-4 p-5 rounded-xl border bg-card shadow-sm">
                  <p className="text-sm font-semibold">Register New Webhook</p>
                  <Input
                    placeholder="Webhook name (e.g. Test Cases Trigger)"
                    value={webhookName}
                    onChange={(e) => setWebhookName(e.target.value)}
                    className="bg-background"
                  />

                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Events to listen for:</p>
                    <div className="flex flex-wrap gap-2">
                      {WEBHOOK_EVENTS.map(({ value, label }) => {
                        const isSelected = webhookEvents.includes(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => handleToggleWebhookEvent(value)}
                            className={cn(
                              'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors flex items-center gap-1',
                              isSelected
                                ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30'
                                : 'bg-background text-muted-foreground border-input hover:bg-muted',
                            )}
                          >
                            {isSelected && <CheckCircle2 className="h-3 w-3" />}
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    disabled={!webhookName.trim() || webhookEvents.length === 0 || registerWebhookMutation.isPending}
                    onClick={handleRegisterWebhook}
                  >
                    {registerWebhookMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Register Webhook
                  </Button>
                </div>

                {/* Registered Webhooks List */}
                <div className="space-y-3">
                  <p className="text-sm font-semibold">Registered Webhooks</p>

                  {projectWebhooks.length === 0 ? (
                    <div className="text-sm text-muted-foreground text-center p-6 border rounded-xl bg-card border-dashed">
                      No webhooks registered for this project yet.
                    </div>
                  ) : (
                    projectWebhooks.map((wh) => (
                      <div key={wh.id} className="p-4 rounded-xl border bg-card shadow-sm flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate">{wh.name}</p>
                            <div className="mt-1 flex items-center gap-2">
                              <Badge
                                variant={wh.active ? 'default' : 'secondary'}
                                className="text-[10px] h-5 hover:bg-primary"
                              >
                                {wh.active ? 'Active' : 'Disabled'}
                              </Badge>
                              {wh.lastTriggeredAt && (
                                <span className="text-[11px] text-muted-foreground">
                                  Last: {formatRelative(new Date(wh.lastTriggeredAt), now)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground"
                              title={wh.active ? 'Disable' : 'Enable'}
                              onClick={() =>
                                updateWebhookMutation.mutate(
                                  { id: wh.id, payload: { active: !wh.active } },
                                  {
                                    onSuccess: () =>
                                      toast.success(wh.active ? 'Webhook disabled' : 'Webhook enabled'),
                                  },
                                )
                              }
                              disabled={updateWebhookMutation.isPending}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:bg-destructive/10"
                              title="Delete"
                              onClick={() =>
                                deleteWebhookMutation.mutate(wh.id, {
                                  onSuccess: () => toast.success('Webhook deleted'),
                                })
                              }
                              disabled={deleteWebhookMutation.isPending}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {wh.events.map((evt) => (
                            <span
                              key={evt}
                              className="text-[10px] px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground"
                            >
                              {evt.replace('jira:', '')}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <Separator />

              {/* DANGER ZONE */}
              <section className="pb-8">
                {!confirmRemove ? (
                  <div className="flex flex-col items-start gap-2">
                    <Button
                      variant="outline"
                      className="text-destructive hover:bg-destructive/10 border-destructive/30 hover:border-destructive/50 border-dashed"
                      onClick={() => setConfirmRemove(true)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" /> Remove Project
                    </Button>
                    <p className="text-xs text-muted-foreground max-w-[90%]">
                      Removes this project from monitoring. Existing tickets and generated test cases are not deleted.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-destructive/30 bg-destructive/5 space-y-3">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-destructive">Are you sure?</p>
                        <p className="text-xs text-destructive/80 mt-0.5">
                          This action will detach ReqForge from this Jira project.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={handleRemoveProject}
                        disabled={removeProjectMutation.isPending}
                      >
                        {removeProjectMutation.isPending && (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        )}
                        Confirm Remove
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setConfirmRemove(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            </div>
            {/* END SCROLLABLE BODY */}
          </div>
        ) : (
          /* Keeps Radix happy when no project is selected */
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground p-8">
            No project selected.
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
