import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Globe, Key, Mail, CheckCircle2, XCircle, Loader2, Save } from 'lucide-react';
import { useJiraWorkspaceConfig } from '@/hooks/useJira';
import { useUpdateJiraWorkspaceConfig } from '@/hooks/useJiraMutations';
import { jiraService } from '@/services/jira.service';

interface JiraWorkspaceSettingsProps {
  open: boolean;
  onClose: () => void;
}

export function JiraWorkspaceSettings({ open, onClose }: JiraWorkspaceSettingsProps) {
  const { data: config, isLoading } = useJiraWorkspaceConfig();
  const updateMutation = useUpdateJiraWorkspaceConfig();

  const [jiraBaseUrl, setJiraBaseUrl] = useState('');
  const [serviceAccountEmail, setServiceAccountEmail] = useState('');
  const [serviceAccountToken, setServiceAccountToken] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open && config) {
      setJiraBaseUrl(config.jiraBaseUrl || '');
      setServiceAccountEmail(config.serviceAccountEmail || '');
      setServiceAccountToken(config.serviceAccountToken || '');
      setTestResult(null);
    }
  }, [open, config]);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await jiraService.testWorkspaceConnection({
        jiraBaseUrl,
        serviceAccountEmail,
        serviceAccountToken: serviceAccountToken && !/^\*+/.test(serviceAccountToken) ? serviceAccountToken : undefined,
      });
      setTestResult(result);
    } catch {
      setTestResult({ success: false, message: 'Request failed' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    updateMutation.mutate(
      {
        jiraBaseUrl: jiraBaseUrl.replace(/\/$/, ''),
        serviceAccountEmail,
        serviceAccountToken: serviceAccountToken && !/^\*+/.test(serviceAccountToken) ? serviceAccountToken : undefined,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet open={open} onOpenChange={(val) => !val && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[480px] sm:max-w-none border-l border-border bg-background p-0 flex flex-col shadow-2xl">
        <SheetHeader className="p-6 border-b border-border bg-muted/20">
          <SheetTitle className="text-xl font-semibold text-foreground flex items-center gap-3">
            <span className="p-2 bg-blue-500/10 text-blue-500 rounded-md">
              <Globe className="w-5 h-5" />
            </span>
            Jira Workspace
          </SheetTitle>
          <SheetDescription className="text-muted-foreground mt-2">
            Configure a shared service account for all project syncs. This replaces the need for every user to maintain a personal Jira token.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isLoading ? (
            <div className="h-40 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5" /> Jira Base URL
                </label>
                <Input
                  placeholder="https://your-org.atlassian.net"
                  value={jiraBaseUrl}
                  onChange={(e) => setJiraBaseUrl(e.target.value)}
                  className="bg-background font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">The root URL of your Jira Cloud or Server instance.</p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5" /> Service Account Email
                </label>
                <Input
                  placeholder="service-account@your-company.com"
                  value={serviceAccountEmail}
                  onChange={(e) => setServiceAccountEmail(e.target.value)}
                  className="bg-background text-sm"
                />
                <p className="text-xs text-muted-foreground">The email address of the Jira service account. Use a read-only account.</p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                  <Key className="w-3.5 h-3.5" /> API Token
                </label>
                <Input
                  type="password"
                  placeholder={config?.serviceAccountToken ? 'Leave blank to keep current token' : 'ATATT3xFfGF...'}
                  value={serviceAccountToken}
                  onChange={(e) => { setServiceAccountToken(e.target.value); setTestResult(null); }}
                  className="bg-background font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Generate at <span className="font-mono">id.atlassian.com → Security → API tokens</span>. Stored encrypted (AES-256-GCM).
                </p>
              </div>

              {testResult && (
                <div className={`flex items-start gap-3 p-4 rounded-lg border text-sm ${testResult.success ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-400'}`}>
                  {testResult.success ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="bg-muted/30 border border-border rounded-lg p-4 text-sm text-muted-foreground space-y-2">
                <p className="font-semibold text-foreground text-xs uppercase tracking-wider">Why a service account?</p>
                <p>Using a dedicated service account means syncs work reliably regardless of which user triggers them. Individual users no longer need to configure personal Jira tokens.</p>
              </div>
            </>
          )}
        </div>

        <SheetFooter className="p-6 border-t border-border bg-muted/20 flex items-center justify-between sm:justify-between gap-3">
          <Button variant="ghost" onClick={onClose} className="text-muted-foreground hover:text-foreground">
            Cancel
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleTest}
              disabled={testing || !jiraBaseUrl || !serviceAccountEmail}
              className="text-xs"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" /> : null}
              Test Connection
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleSave}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
