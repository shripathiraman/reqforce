import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  Settings2,
  Clock,
  Trash2,
  Plus,
  Activity,
  DollarSign,
  Link2,
  AlertCircle,
  BarChart2,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { formatRelative } from 'date-fns';
import { useJiraProjects, useJiraWebhooks, useJiraProjectConfig, useJiraWorkspaceConfig } from '@/hooks/useJira';
import { useSyncJiraTickets, useRemoveProject } from '@/hooks/useJiraMutations';
import { jiraService } from '@/services/jira.service';
import { queryKeys } from '@/config/query-keys.config';
import { getErrorMessage } from '@/utils/http';
import type { JiraProject } from '@/types/jira.types';
import { JiraProjectConfigModal } from './JiraProjectConfigModal';
import { JiraWorkspaceSettings } from './JiraWorkspaceSettings';

interface ProjectCardProps {
  project: JiraProject;
  onClick: () => void;
  onScoringConfig: () => void;
}

function ProjectCard({ project, onClick, onScoringConfig }: ProjectCardProps) {
  const removeProjectMutation = useRemoveProject();
  const { data: config, isLoading: configLoading } = useJiraProjectConfig(project.projectKey);

  const issueTypeBadgeCount = config?.allowedIssueTypes?.length || 0;
  const statusBadgeCount = config?.triggerStatuses?.length || 0;
  const fieldExtractCount = config?.fieldsToExtract?.length || 0;

  const projectLastSyncedAt = project.lastSyncedAt || null;
  const projectTicketCount = project.ticketCount ?? 0;

  const [now] = useState(() => Date.now());
  const isStale = projectLastSyncedAt
    ? now - new Date(projectLastSyncedAt).getTime() > 86_400_000
    : true;
  
  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to stop monitoring ${project.projectName}?`)) {
      removeProjectMutation.mutate(project.id, {
        onSuccess: () => toast.success(`Project ${project.projectKey} removed`),
      });
    }
  };

  let syncTimeDisplay = 'NEVER SYNCED';
  if (projectLastSyncedAt) {
    const d = new Date(projectLastSyncedAt);
    if (!isNaN(d.getTime())) {
      syncTimeDisplay = `SYNCED ${formatRelative(d, new Date())}`;
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card transition-all shadow-sm hover:shadow-md overflow-hidden">
      <div className="p-5 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", projectLastSyncedAt && !isStale ? "bg-emerald-500" : "bg-amber-500")} />
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-lg text-foreground leading-none">{project.projectName}</h3>
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground leading-none">
                {project.projectKey}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-1 rounded-full text-xs font-semibold">
              <span>{projectTicketCount} ISSUES</span>
            </div>
            <div className="flex items-center gap-1.5 bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 px-2 py-1 rounded-full text-xs font-semibold">
              <span>{statusBadgeCount} TRIGGERS</span>
            </div>
          </div>
        </div>

        {/* Details Grid */}
        <div className="grid grid-cols-3 gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">ISSUE TYPES</span>
            <span className="text-sm font-medium text-foreground">
              {configLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : 
                (issueTypeBadgeCount > 0 ? config?.allowedIssueTypes.join(', ') : 'All Types')}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">TRIGGER STATUS</span>
            <span className="text-sm font-medium text-foreground">
               {configLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : 
                (statusBadgeCount > 0 ? config?.triggerStatuses.join(', ') : 'None')}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">FIELDS SYNCED</span>
            <span className="text-sm font-medium text-foreground">
               {configLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : 
                (fieldExtractCount > 0 ? `${fieldExtractCount} Fields` : 'All Fields')}
            </span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-border bg-muted/10 px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Clock className="w-3.5 h-3.5" />
          <span className="text-xs font-medium uppercase">
            {syncTimeDisplay}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={handleRemove} className="h-8 w-8 text-muted-foreground hover:text-red-500 hover:bg-red-500/10">
            <Trash2 className="w-4 h-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={onClick} className="h-8 text-xs font-semibold text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900 bg-transparent hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-700 dark:hover:text-blue-300">
            <Settings2 className="w-3.5 h-3.5 mr-2" />
            CONFIGURE RULES
          </Button>
          <Button variant="outline" size="sm" onClick={onScoringConfig} className="h-8 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900 bg-transparent hover:bg-emerald-50 dark:hover:bg-emerald-900/20">
            <BarChart2 className="w-3.5 h-3.5 mr-2" />
            SCORING
          </Button>
        </div>
      </div>
    </div>
  );
}

export function JiraPage() {
  const navigate = useNavigate();
  const { data: projectsData } = useJiraProjects();
  useJiraWebhooks(); // keep cache warm for webhook count
  const { data: workspaceConfig } = useJiraWorkspaceConfig();

  const syncMutation = useSyncJiraTickets();
  const queryClient = useQueryClient();

  const [selectedProject, setSelectedProject] = useState<JiraProject | null>(null);
  const [showAddProject, setShowAddProject] = useState(false);
  const [showWorkspaceSettings, setShowWorkspaceSettings] = useState(false);
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState('');

  const projects: JiraProject[] = Array.isArray(projectsData) ? projectsData : [];

  const addProject = useMutation({
    mutationFn: () => jiraService.addProject({ projectKey, projectName, pollingEnabled: true }),
    onSuccess: () => {
      toast.success('Jira project added');
      setProjectKey('');
      setProjectName('');
      setShowAddProject(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projects() });
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to add Jira project')),
  });

  return (
    <div className="flex flex-col gap-8 pb-8 max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-8 mt-6">
      
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground">JIRA Configuration</h1>
          <p className="text-muted-foreground mt-1">Deep-sync rules, workflow triggers, and field extraction mapping.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} className="font-semibold text-muted-foreground hover:text-foreground">
            {syncMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sync All
          </Button>
        </div>
      </div>

      {/* Workspace Config Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {workspaceConfig?.isConfigured ? (
            <div className="flex items-center gap-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3 py-1.5 rounded-full text-[11px] font-bold tracking-wider uppercase border border-emerald-500/20">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {workspaceConfig.jiraBaseUrl || 'Workspace Connected'}
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 py-1.5 rounded-full text-[11px] font-bold tracking-wider uppercase border border-amber-500/20">
              <AlertCircle className="w-3.5 h-3.5" />
              No Service Account — using personal tokens
            </div>
          )}
        </div>
        <button
          onClick={() => setShowWorkspaceSettings(true)}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground cursor-pointer transition-colors px-3 py-1.5 text-[11px] font-bold tracking-wider uppercase"
        >
          <Activity className="w-4 h-4" />
          Workspace Settings
        </button>
      </div>

      <ErrorBoundary>
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          {/* Left Column: Monitored Projects */}
          <div className="xl:col-span-2 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-foreground">Monitored Projects</h2>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setShowAddProject(!showAddProject)}
                className="text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-900/10 hover:bg-blue-100 dark:hover:bg-blue-900/30 font-semibold h-8"
              >
                <Plus className="w-4 h-4 mr-1.5" /> Add Project
              </Button>
            </div>

            {showAddProject && (
              <div className="rounded-2xl border border-border bg-card p-5 animate-in slide-in-from-top-2 fade-in duration-200 shadow-sm">
                <h3 className="mb-1 text-sm font-bold uppercase tracking-wider text-muted-foreground">Connect New Project</h3>
                {workspaceConfig?.jiraBaseUrl && (
                  <p className="text-xs text-muted-foreground mb-4">Will use workspace URL: <span className="font-mono">{workspaceConfig.jiraBaseUrl}</span></p>
                )}
                <div className="grid gap-4 md:grid-cols-2 mb-4">
                  <Input placeholder="Project key (e.g. TES)" value={projectKey} onChange={(event) => setProjectKey(event.target.value.toUpperCase())} className="bg-background" />
                  <Input placeholder="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} className="bg-background" />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setShowAddProject(false)} size="sm" className="h-9 font-medium">Cancel</Button>
                  <Button onClick={() => addProject.mutate()} disabled={addProject.isPending || !projectKey || !projectName} size="sm" className="h-9 font-medium bg-blue-600 hover:bg-blue-700 text-white">
                    {addProject.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Connect Project
                  </Button>
                </div>
              </div>
            )}

            {projects.length === 0 && !showAddProject ? (
              <EmptyState icon={Link2} title="No Jira projects configured" description="Add a project above to start syncing and generating test cases." />
            ) : (
              <div className="space-y-4">
                {projects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onClick={() => setSelectedProject(project)}
                    onScoringConfig={() =>
                      navigate(`/admin/jira/${project.id}/scoring-config`)
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Global Sync Engine */}
          <div className="xl:col-span-1 space-y-6">
            
            <div className="rounded-2xl bg-card text-card-foreground shadow-xl overflow-hidden border border-border relative">
              {/* Top subtle gradient overlay */}
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500 opacity-50" />

              <div className="p-6">
                <div className="flex items-center gap-3 mb-8">
                  <Activity className="w-5 h-5 text-blue-500 dark:text-blue-400" />
                  <h2 className="text-sm font-bold tracking-widest uppercase text-foreground">Global Sync Engine</h2>
                </div>

                <div className="space-y-6">
                  <div>
                    <h3 className="text-[10px] font-bold tracking-widest uppercase text-muted-foreground mb-2">Polling Frequency</h3>
                    <div className="flex items-center justify-between bg-muted/50 border border-border rounded-lg p-3">
                      <span className="font-semibold text-sm text-foreground">Every 15 minutes</span>
                      <span className="text-[10px] font-bold text-blue-500 dark:text-blue-400 uppercase tracking-widest cursor-pointer hover:text-blue-600 dark:hover:text-blue-300">Edit</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-[10px] font-bold tracking-widest uppercase text-muted-foreground mb-2">Estimated Costs</h3>
                    <div className="flex items-center gap-3">
                      <DollarSign className="w-6 h-6 text-emerald-500 dark:text-emerald-400" />
                      <div className="flex flex-col">
                        <span className="text-2xl font-bold leading-none text-foreground">$0.12 <span className="text-sm text-muted-foreground font-normal">/mo</span></span>
                        <span className="text-[10px] font-bold tracking-widest uppercase text-muted-foreground mt-1">Minimal Utilization</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-card border border-border shadow-sm p-6">
              <div className="flex items-center gap-2 mb-4">
                <CheckCircle2 className="w-5 h-5 text-muted-foreground" />
                <h2 className="text-sm font-bold tracking-widest uppercase text-muted-foreground">Security Guardrails</h2>
              </div>
              <ul className="space-y-3">
                <li className="flex items-start gap-3">
                  <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-sm font-medium text-foreground">PII scrubbing enabled on description fields.</span>
                </li>
                <li className="flex items-start gap-3">
                  <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-sm font-medium text-foreground">Read-only API key access enforced.</span>
                </li>
              </ul>
            </div>

          </div>
        </div>
      </ErrorBoundary>

      <JiraProjectConfigModal
        project={selectedProject}
        open={!!selectedProject}
        onClose={() => setSelectedProject(null)}
      />

      <JiraWorkspaceSettings
        open={showWorkspaceSettings}
        onClose={() => setShowWorkspaceSettings(false)}
      />
    </div>
  );
}
