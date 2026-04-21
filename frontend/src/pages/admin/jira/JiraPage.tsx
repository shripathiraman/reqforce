import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Webhook,
  Link2,
  Loader2,
  RefreshCw,
  Folder,
  Ticket,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { formatRelative } from 'date-fns';
import { useJiraProjects, useJiraWebhooks, useJiraTicketStats, useJiraProjectConfig } from '@/hooks/useJira';
import { useSyncJiraTickets, useSyncProject } from '@/hooks/useJiraMutations';
import { jiraService } from '@/services/jira.service';
import { queryKeys } from '@/config/query-keys.config';
import { getErrorMessage } from '@/utils/http';
import type { JiraProject, JiraWebhookRegistration } from '@/types/jira.types';
import { JiraProjectDrawer } from './JiraProjectDrawer';

function KpiCard({
  label,
  value,
  subLabel,
  subLabelColor,
  icon,
  iconBgColor,
  iconColor,
}: {
  label: string;
  value: string | number;
  subLabel: string;
  subLabelColor?: string;
  icon: React.ReactNode;
  iconBgColor: string;
  iconColor: string;
}) {
  return (
    <Card className="border-border/60 shadow-sm transition-all hover:shadow-md">
      <CardContent className="p-5 flex items-center gap-4">
        <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-lg', iconBgColor, iconColor)}>
          {icon}
        </div>
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
          <div className="flex items-baseline gap-2">
            <h2 className="text-2xl font-bold tracking-tight">{value}</h2>
          </div>
          <p className={cn('text-xs font-medium', subLabelColor || 'text-muted-foreground')}>
            {subLabel}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

interface ProjectCardProps {
  project: JiraProject;
  onClick: () => void;
}

function ProjectCard({ project, onClick }: ProjectCardProps) {
  const syncProject = useSyncProject();
  const { data: config, isLoading: configLoading } = useJiraProjectConfig(project.projectKey);

  const issueTypeBadgeCount = config?.allowedIssueTypes?.length || 0;
  const statusBadgeCount = config?.triggerStatuses?.length || 0;
  
  const projectData = project as unknown as { lastSyncedAt?: string; ticketCount?: number };
  const projectLastSyncedAt = projectData.lastSyncedAt || project.updatedAt;
  const projectTicketCount = projectData.ticketCount ?? '--';
  const [now] = useState(() => Date.now());
  const isStale = projectLastSyncedAt
    ? now - new Date(projectLastSyncedAt).getTime() > 86_400_000 // 24h
    : true;
  const autoGenerate = config?.autoGenerate ?? false;

  const handleSyncNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    syncProject.mutate(project.projectKey);
  };

  return (
    <div 
      className={cn("rounded-lg border bg-card transition-all cursor-pointer border-border hover:border-primary/50 hover:shadow-sm")}
      onClick={onClick}
    >
      <div className="flex items-center justify-between px-5 py-4">
        {/* Left: status dot + key badge + name */}
        <div className="flex items-center gap-3">
          <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", projectLastSyncedAt && !isStale ? "bg-green-500" : "bg-amber-500")} />
          <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400 shrink-0">
            {project.projectKey}
          </span>
          <div className="min-w-0 pr-4">
            <p className="font-medium text-sm truncate">{project.projectName}</p>
            <p className="text-xs text-muted-foreground truncate hidden sm:block max-w-[200px] xl:max-w-xs">{project.jiraUrl || 'Custom Jira Configuration'}</p>
          </div>
        </div>

        {/* Right: mini stats + sync button */}
        <div className="flex items-center gap-4 shrink-0">
          {/* Mini stats */}
          {!configLoading && (
            <div className="hidden xl:flex items-center gap-3 text-xs text-muted-foreground mr-2 font-medium">
              <span className="flex items-center gap-1.5"><Ticket className="h-3.5 w-3.5" /> <span>{projectTicketCount} tickets</span></span>
              <span>·</span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-500/80" />
                {issueTypeBadgeCount > 0 ? `${issueTypeBadgeCount} type${issueTypeBadgeCount > 1 ? 's' : ''}` : 'All types'}
              </span>
              <span>·</span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500/80" />
                {statusBadgeCount > 0 ? `${statusBadgeCount} status${statusBadgeCount > 1 ? 'es' : ''}` : 'All statuses'}
              </span>
              <span>·</span>
              <span className={cn(autoGenerate ? "text-violet-600 dark:text-violet-400" : "")}>⚡ Auto: {autoGenerate ? 'ON' : 'OFF'}</span>
            </div>
          )}

          {/* Sync Now button */}
          <Button
            size="sm"
            variant="outline"
            onClick={handleSyncNow}
            disabled={syncProject.isPending}
            className="hidden sm:flex h-8 text-xs font-medium bg-background"
          >
            {syncProject.isPending ? <Loader2 className="h-3 w-3 mr-1.5 animate-spin" /> : <RefreshCw className="h-3 w-3 mr-1.5" />}
            Sync Now
          </Button>

          {/* Last synced */}
          <div className="hidden lg:flex flex-col items-end justify-center min-w-[100px]">
             <span className={cn("text-xs leading-none", isStale ? "text-amber-500 font-medium" : "text-muted-foreground")}>
               {projectLastSyncedAt ? formatRelative(new Date(projectLastSyncedAt), new Date()) : 'Never synced'}
             </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function JiraProjectsSection({ 
  projects, 
  onSelectProject 
}: { 
  projects: JiraProject[], 
  onSelectProject: (p: JiraProject) => void 
}) {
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

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">Monitored Jira Projects</CardTitle>
            <CardDescription className="mt-1">Configure which projects to monitor and which issue types and statuses to sync.</CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="h-9"
          >
            {syncMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sync All
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-lg border bg-muted/20 p-4">
           <h3 className="mb-3 text-sm font-medium">Connect New Project</h3>
           <div className="grid gap-4 md:grid-cols-3 mb-4">
             <Input placeholder="Project key (e.g. TES)" value={projectKey} onChange={(event) => setProjectKey(event.target.value.toUpperCase())} className="bg-background" />
             <Input placeholder="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} className="bg-background" />
             <Input placeholder="https://your-org.atlassian.net" value={jiraUrl} onChange={(event) => setJiraUrl(event.target.value)} className="bg-background" />
           </div>
           <Button onClick={() => addProject.mutate()} disabled={addProject.isPending || !projectKey || !projectName} size="sm" className="h-9">
             {addProject.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
             Add Project
           </Button>
        </div>

        {projects.length === 0 ? (
          <EmptyState icon={Link2} title="No Jira projects configured" description="Add a project above to start syncing and generating test cases." />
        ) : (
          <div className="space-y-3">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onClick={() => onSelectProject(project)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function JiraPage() {
  const { data: projectsData } = useJiraProjects();
  const { data: webhooksData } = useJiraWebhooks();
  const { data: statsData } = useJiraTicketStats();

  const [selectedProject, setSelectedProject] = useState<JiraProject | null>(null);

  const projects: JiraProject[] = Array.isArray(projectsData) ? projectsData : [];
  const webhooks: JiraWebhookRegistration[] = Array.isArray(webhooksData) ? webhooksData : [];
  
  const totalTickets = statsData?.total ?? 0;
  const lastSyncTime = statsData?.lastSyncedAt;
  
  const [now] = useState(() => Date.now());
  const isStale = lastSyncTime
    ? now - new Date(lastSyncTime).getTime() > 86_400_000 // 24h
    : true;

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (!selectedProject || !projects.length) return;
    const currentIndex = projects.findIndex((p) => p.id === selectedProject.id);
    if (direction === 'prev' && currentIndex > 0) {
      setSelectedProject(projects[currentIndex - 1]);
    } else if (direction === 'next' && currentIndex < projects.length - 1) {
      setSelectedProject(projects[currentIndex + 1]);
    }
  };

  const currentIndex = projects.findIndex((p) => p.id === selectedProject?.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < projects.length - 1;

  return (
    <>
      <PageContainer title="Jira Configuration" description="Manage Jira projects, sync rules, and webhooks as a unified service.">
        <ErrorBoundary>
          <div className="space-y-6">
            
            {/* KPI CARDS SECTION */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-2">
              <KpiCard
                label="Monitored Projects"
                value={projects.length}
                subLabel="active integrations"
                icon={<Folder className="h-6 w-6" />}
                iconBgColor="bg-blue-500/10"
                iconColor="text-blue-500"
              />
              <KpiCard
                label="Tickets Synced"
                value={totalTickets}
                subLabel="across all projects"
                icon={<Ticket className="h-6 w-6" />}
                iconBgColor="bg-purple-500/10"
                iconColor="text-purple-500"
              />
              <KpiCard
                label="Global Sync Health"
                value={lastSyncTime ? formatRelative(new Date(lastSyncTime), new Date()) : 'Never'}
                subLabel={isStale ? '⚠ Stale data' : '● Up to date'}
                subLabelColor={isStale ? 'text-amber-500' : 'text-green-500'}
                icon={<RefreshCw className="h-6 w-6" />}
                iconBgColor="bg-emerald-500/10"
                iconColor="text-emerald-500"
              />
              <KpiCard
                label="Active Webhooks"
                value={webhooks.length}
                subLabel="listening for updates"
                icon={<Webhook className="h-6 w-6" />}
                iconBgColor="bg-orange-500/10"
                iconColor="text-orange-500"
              />
            </div>

            <JiraProjectsSection 
              projects={projects} 
              onSelectProject={(p) => setSelectedProject(p)} 
            />
          </div>
        </ErrorBoundary>
      </PageContainer>

      {/* RIGHT-SIDE DRAWER */}
      <JiraProjectDrawer
        project={selectedProject}
        open={!!selectedProject}
        onClose={() => setSelectedProject(null)}
        onNavigate={handleNavigate}
        hasPrev={hasPrev}
        hasNext={hasNext}
      />
    </>
  );
}
