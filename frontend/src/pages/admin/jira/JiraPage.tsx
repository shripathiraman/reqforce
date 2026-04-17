import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Webhook, Link2, Loader2, Trash2, Copy, Power } from 'lucide-react';
import { SyncTicketsButton } from '@/components/shared/SyncTicketsButton';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { useAuth } from '@/providers/AuthProvider';
import { useJiraProjects, useJiraWebhooks } from '@/hooks/useJira';
import { useSyncJiraTickets, useRegisterWebhook, useUpdateWebhook, useDeleteWebhook } from '@/hooks/useJiraMutations';
import { useUpdateJiraConfig } from '@/hooks/useSettingsMutations';
import { jiraService } from '@/services/jira.service';
import { queryKeys } from '@/config/query-keys.config';
import { getErrorMessage } from '@/utils/http';
import type { JiraProject, JiraWebhookEvent, JiraWebhookRegistration } from '@/types/jira.types';

function JiraCredentialsForm({ userId, initialEmail }: { userId?: string; initialEmail: string }) {
  const [jiraEmail, setJiraEmail] = useState(initialEmail);
  const [apiToken, setApiToken] = useState('');
  const updateJiraCredentials = useUpdateJiraConfig();
  const validateToken = useMutation({
    mutationFn: () => jiraService.validateToken(),
    onSuccess: (result) => {
      toast.success(result.valid ? 'Jira token validated' : result.message ?? 'Token validation completed');
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to validate Jira token')),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Personal Jira Credentials</CardTitle>
        <CardDescription>Store the Jira email and API token used for sync and ticket retrieval.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium">Jira Email</label>
            <Input placeholder="you@company.com" className="mt-1" value={jiraEmail} onChange={(e) => setJiraEmail(e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium">API Token</label>
            <Input type="password" placeholder="••••••••" className="mt-1" value={apiToken} onChange={(e) => setApiToken(e.target.value)} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => updateJiraCredentials.mutate({ userId: userId ?? '', jiraEmail, jiraApiToken: apiToken }, {
              onSuccess: () => toast.success('Jira credentials saved'),
              onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to save Jira credentials')),
            })}
            disabled={updateJiraCredentials.isPending || !userId || !jiraEmail || !apiToken}
          >
            {updateJiraCredentials.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Credentials
          </Button>
          <Button size="sm" variant="outline" onClick={() => validateToken.mutate()} disabled={validateToken.isPending}>
            Validate Token
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function JiraProjectsSection({ projects }: { projects: JiraProject[] }) {
  const queryClient = useQueryClient();
  const syncMutation = useSyncJiraTickets();
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState('');
  const [jiraUrl, setJiraUrl] = useState('');

  const addProject = useMutation({
    mutationFn: () => jiraService.addProject({ projectKey, projectName, jiraUrl: jiraUrl || undefined, pollingEnabled: true }),
    onSuccess: () => {
      toast.success('Jira project added');
      setProjectKey('');
      setProjectName('');
      setJiraUrl('');
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projects() });
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to add Jira project')),
  });

  const removeProject = useMutation({
    mutationFn: (id: string) => jiraService.removeProject(id),
    onSuccess: () => {
      toast.success('Jira project removed');
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projects() });
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to remove Jira project')),
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Monitored Jira Projects</CardTitle>
            <CardDescription>Add or remove Jira projects surfaced in Stage 1.</CardDescription>
          </div>
          <SyncTicketsButton onClick={() => syncMutation.mutate()} isPending={syncMutation.isPending} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Input placeholder="Project key" value={projectKey} onChange={(event) => setProjectKey(event.target.value)} />
          <Input placeholder="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} />
          <Input placeholder="https://your-org.atlassian.net" value={jiraUrl} onChange={(event) => setJiraUrl(event.target.value)} />
        </div>
        <Button onClick={() => addProject.mutate()} disabled={addProject.isPending || !projectKey || !projectName}>
          {addProject.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Add Project
        </Button>

        {projects.length === 0 ? (
          <EmptyState icon={Link2} title="No Jira projects configured" description="Add a project to enable sync and ticket discovery." />
        ) : (
          <div className="space-y-3">
            {projects.map((project) => (
              <div key={project.id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-medium">{project.projectKey} · {project.projectName}</p>
                  <p className="text-xs text-muted-foreground">{project.jiraUrl}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => removeProject.mutate(project.id)} disabled={removeProject.isPending}>
                  <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const WEBHOOK_EVENTS: { value: JiraWebhookEvent; label: string }[] = [
  { value: 'jira:issue_created', label: 'Issue Created' },
  { value: 'jira:issue_updated', label: 'Issue Updated' },
  { value: 'jira:issue_deleted', label: 'Issue Deleted' },
  { value: 'jira:sprint_started', label: 'Sprint Started' },
  { value: 'jira:sprint_closed', label: 'Sprint Closed' },
];

function WebhooksSection({
  webhooks,
  projects,
}: {
  webhooks: JiraWebhookRegistration[];
  projects: JiraProject[];
}) {
  const registerWebhook = useRegisterWebhook();
  const updateWebhook = useUpdateWebhook();
  const deleteWebhook = useDeleteWebhook();
  const [name, setName] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<JiraWebhookEvent[]>([
    'jira:issue_created',
    'jira:issue_updated',
  ]);

  const toggleEvent = (event: JiraWebhookEvent) => {
    setSelectedEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event],
    );
  };

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    toast.success('Callback URL copied to clipboard');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Webhook className="h-4 w-4" /> Webhooks
        </CardTitle>
        <CardDescription>
          Register webhooks so Jira pushes events to TestGen in real-time. Copy the
          callback URL into Jira → Settings → System → WebHooks.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Register form */}
        <div className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-medium">Register New Webhook</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              placeholder="Webhook name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <select
              className="h-10 rounded-md border bg-transparent px-3 text-sm"
              value={projectKey}
              onChange={(e) => setProjectKey(e.target.value)}
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.projectKey}>
                  {p.projectKey} — {p.projectName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {WEBHOOK_EVENTS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => toggleEvent(value)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs transition-colors',
                  selectedEvents.includes(value)
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            onClick={() =>
              registerWebhook.mutate(
                {
                  name,
                  events: selectedEvents,
                  projectKey: projectKey || undefined,
                },
                {
                  onSuccess: () => {
                    toast.success('Webhook registered — copy the callback URL and paste it into Jira');
                    setName('');
                    setProjectKey('');
                  },
                  onError: (error: unknown) =>
                    toast.error(getErrorMessage(error, 'Failed to register webhook')),
                },
              )
            }
            disabled={registerWebhook.isPending || !name || selectedEvents.length === 0}
          >
            {registerWebhook.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Register Webhook
          </Button>
        </div>

        {/* List */}
        {webhooks.length === 0 ? (
          <EmptyState
            icon={Webhook}
            title="No webhooks registered"
            description="Register a webhook to receive real-time events from Jira."
          />
        ) : (
          <div className="space-y-3">
            {webhooks.map((wh) => (
              <div key={wh.id} className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium truncate">{wh.name}</p>
                      <Badge variant={wh.active ? 'default' : 'secondary'} className="text-[10px]">
                        {wh.active ? 'Active' : 'Disabled'}
                      </Badge>
                      {wh.projectKey && (
                        <Badge variant="outline" className="text-[10px]">
                          {wh.projectKey}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <code className="text-[11px] text-muted-foreground truncate max-w-sm">
                        {wh.callbackUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyUrl(wh.callbackUrl)}
                        className="text-muted-foreground hover:text-foreground"
                        title="Copy callback URL"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateWebhook.mutate(
                          { id: wh.id, payload: { active: !wh.active } },
                          {
                            onSuccess: () =>
                              toast.success(wh.active ? 'Webhook disabled' : 'Webhook enabled'),
                            onError: (error: unknown) =>
                              toast.error(getErrorMessage(error, 'Failed to update webhook')),
                          },
                        )
                      }
                      disabled={updateWebhook.isPending}
                    >
                      <Power className="mr-1.5 h-3.5 w-3.5" />
                      {wh.active ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        deleteWebhook.mutate(wh.id, {
                          onSuccess: () => toast.success('Webhook deleted'),
                          onError: (error: unknown) =>
                            toast.error(getErrorMessage(error, 'Failed to delete webhook')),
                        })
                      }
                      disabled={deleteWebhook.isPending}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {wh.events.map((evt) => (
                    <Badge key={evt} variant="outline" className="text-[10px]">
                      {evt.replace('jira:', '')}
                    </Badge>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Triggered {wh.triggerCount} time{wh.triggerCount !== 1 ? 's' : ''}
                  {wh.lastTriggeredAt && ` · Last: ${new Date(wh.lastTriggeredAt).toLocaleString()}`}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function JiraPage() {
  const { user } = useAuth();
  const { data: projectsData } = useJiraProjects();
  const { data: webhooksData } = useJiraWebhooks();
  const projects: JiraProject[] = Array.isArray(projectsData) ? projectsData : [];
  const webhooks: JiraWebhookRegistration[] = Array.isArray(webhooksData) ? webhooksData : [];

  return (
    <PageContainer title="Jira Configuration" description="Manage Jira integration, projects, and webhooks.">
      <ErrorBoundary>
        <div className="space-y-4">
          <JiraCredentialsForm key={`${user?.id ?? 'anon'}:${user?.email ?? ''}`} userId={user?.id} initialEmail={user?.email ?? ''} />
          <JiraProjectsSection projects={projects} />
          <WebhooksSection webhooks={webhooks} projects={projects} />
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
