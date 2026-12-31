import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  BrainCircuit,
  CheckCircle2,
  Info,
  Link2,
  Loader2,
  Plug,
  Lock,
  User,
  XCircle,
} from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { useBranding } from '@/providers/BrandingProvider';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { profileService } from '@/services/profile.service';
import type { ProfileResponse } from '@/services/profile.service';
import { jiraService } from '@/services/jira.service';
import { useTestLlmConnection } from '@/hooks/useSettingsMutations';
import { ChangePasswordSection } from './ChangePasswordSection';
import {
  jiraTokenSchema,
  llmKeysSchema,
  type JiraTokenInput,
  type LlmKeysInput,
} from '@/schemas/profile.schemas';
import { ROLE_LABELS } from '@/config/constants';

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.split(' ');
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
}

function formatDate(date?: string): string {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function JiraIntegrationSection({
  hasJiraApiToken,
}: {
  hasJiraApiToken: boolean;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<JiraTokenInput>({
    resolver: zodResolver(jiraTokenSchema),
    defaultValues: { jiraApiToken: '' },
  });

  const mutation = useMutation({
    mutationFn: (data: JiraTokenInput) => profileService.updateMyJiraToken(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      toast.success('Jira token settings saved');
      reset({ jiraApiToken: '' });
    },
    onError: (error: any) => {
      const message = error.response?.data?.message || error.message || 'Failed to save Jira token';
      toast.error(message);
    },
  });

  const validateTokenMutation = useMutation({
    mutationFn: () => jiraService.validateToken(),
    onSuccess: (result) => {
      if (result.valid) {
        toast.success(result.message ?? 'Jira token is valid');
        return;
      }

      toast.error(result.message ?? 'Jira token validation failed');
    },
    onError: (error: any) => {
      const message = error.response?.data?.message || error.message || 'Failed to validate Jira token';
      toast.error(message);
    },
  });

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-white">
          <Link2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          Jira Integration
        </CardTitle>
        <CardDescription className="text-slate-600 dark:text-slate-400">
          Save your personal Jira API token for ticket sync operations.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 p-6 pt-0">
        <div
          className={
            hasJiraApiToken
              ? 'flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400'
              : 'flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
          }
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>
            {hasJiraApiToken
              ? 'Personal Jira token is configured.'
              : 'No Jira token configured yet.'}
          </span>
        </div>

        <form
          onSubmit={handleSubmit((data) => {
            const token = data.jiraApiToken?.trim();
            mutation.mutate(token ? { jiraApiToken: token } : {});
          })}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="jiraApiToken" className="text-sm font-medium text-slate-700 dark:text-slate-300">Jira API Token</Label>
            <Input
              id="jiraApiToken"
              type="password"
              placeholder={
                hasJiraApiToken
                  ? 'Leave blank to keep current token, save blank to clear'
                  : 'Paste your Atlassian API token'
              }
              {...register('jiraApiToken')}
              disabled={mutation.isPending}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-1 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
            />
            {errors.jiraApiToken && (
              <p className="text-sm text-red-400">{errors.jiraApiToken.message}</p>
            )}
            <a
              href="https://id.atlassian.com/manage-profile/security/api-tokens"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Generate Atlassian API token
            </a>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white transition-colors duration-200 hover:bg-indigo-500"
            >
              {mutation.isPending ? 'Saving...' : 'Save Jira Token'}
            </Button>
            <Button
              type="button"
              disabled={mutation.isPending || validateTokenMutation.isPending || !hasJiraApiToken}
              onClick={() => validateTokenMutation.mutate()}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700 transition-colors duration-200 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
            >
              {validateTokenMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Validate Token
            </Button>
            {hasJiraApiToken && (
              <Button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ jiraApiToken: '' })}
                className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-2 text-sm text-red-400 transition-colors duration-200 hover:bg-red-500/20"
              >
                Clear Token
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function KeyResolutionRow({
  label,
  provider,
  source,
}: {
  label: string;
  provider: string;
  source: 'personal' | 'org';
}) {
  const resolutionLabel = source === 'personal' ? 'Personal key' : 'Org key';

  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-slate-700 dark:text-slate-300">{label} ({provider || 'not set'})</span>
      <span
        className={`rounded-full border px-2.5 py-0.5 text-xs ${
          source === 'personal'
            ? 'border-emerald-500/20 bg-emerald-500/15 text-emerald-400'
            : 'border-amber-500/20 bg-amber-500/15 text-amber-400'
        }`}
      >
        {resolutionLabel}
      </span>
    </div>
  );
}

function LlmApiKeysSection({
  primaryProvider,
  fallbackProvider,
  hasPrimaryKey,
  hasFallbackKey,
}: {
  primaryProvider: string;
  fallbackProvider: string;
  hasPrimaryKey: boolean;
  hasFallbackKey: boolean;
}) {
  const { appName } = useBranding();
  const queryClient = useQueryClient();
  const [primaryStatus, setPrimaryStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [fallbackStatus, setFallbackStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<LlmKeysInput>({
    resolver: zodResolver(llmKeysSchema),
    defaultValues: { primaryLlmApiKey: '', fallbackLlmApiKey: '' },
  });
  const primaryKeyValue = watch('primaryLlmApiKey') ?? '';
  const fallbackKeyValue = watch('fallbackLlmApiKey') ?? '';
  const primaryTest = useTestLlmConnection();
  const fallbackTest = useTestLlmConnection();

  const mutation = useMutation({
    mutationFn: (data: LlmKeysInput) => profileService.updateMyLlmKeys(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      toast.success('LLM API keys saved');
      reset({ primaryLlmApiKey: '', fallbackLlmApiKey: '' });
      setPrimaryStatus('idle');
      setFallbackStatus('idle');
    },
    onError: (error: any) => {
      const message = error.response?.data?.message || error.message || 'Failed to save LLM API keys';
      toast.error(message);
    },
  });

  const runKeyTest = ({
    provider,
    apiKey,
    setStatus,
    mutation,
  }: {
    provider: string;
    apiKey: string;
    setStatus: (status: 'idle' | 'success' | 'error') => void;
    mutation: ReturnType<typeof useTestLlmConnection>;
  }) => {
    setStatus('idle');
    mutation.mutate(
      { provider, apiKey },
      {
        onSuccess: (result) => {
          setStatus(result.success ? 'success' : 'error');
          if (result.success) {
            toast.success(result.message);
            return;
          }

          toast.error(result.message);
        },
        onError: (error) => {
          setStatus('error');
          const message = (error as any)?.response?.data?.message || (error as Error).message || 'Failed to test API key';
          toast.error(message);
        },
      },
    );
  };

  return (
    <Card className="rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-white">
          <BrainCircuit className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          Personal LLM API Keys
        </CardTitle>
        <CardDescription className="text-slate-600 dark:text-slate-400">
          Your personal key is used first; if not present, {appName} automatically falls back to the org key.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 p-6 pt-0">
        <div className="flex gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>
            Leave fields blank to continue using the organisation API keys from LLM Orchestration.
          </span>
        </div>

        <form
          onSubmit={handleSubmit((data) => {
            const payload: LlmKeysInput = {};
            const primary = data.primaryLlmApiKey?.trim();
            const fallback = data.fallbackLlmApiKey?.trim();

            if (primary) payload.primaryLlmApiKey = primary;
            if (fallback) payload.fallbackLlmApiKey = fallback;

            mutation.mutate(payload);
          })}
          className="space-y-6"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="primaryLlmApiKey" className="text-sm font-medium text-slate-700 dark:text-slate-300">Primary Provider API Key</Label>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs capitalize text-slate-700 dark:bg-slate-700 dark:text-slate-300">{primaryProvider || 'primary'}</span>
            </div>
            <div className="inline-flex w-full items-stretch">
              <Input
                id="primaryLlmApiKey"
                type="password"
                placeholder={
                  hasPrimaryKey
                    ? 'Saved. Leave blank to keep; save blank to clear.'
                    : `Your ${primaryProvider || 'primary'} API key`
                }
                {...register('primaryLlmApiKey', {
                  onChange: () => setPrimaryStatus('idle'),
                })}
                disabled={mutation.isPending}
                className="h-11 flex-1 rounded-l-lg rounded-r-none border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-1 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
              />
              <Button
                type="button"
                disabled={!primaryKeyValue.trim() || primaryTest.isPending}
                className="h-11 shrink-0 rounded-l-none rounded-r-lg border border-l-0 border-slate-300 bg-slate-100 px-4 py-2.5 text-sm text-slate-700 transition-colors duration-200 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                onClick={() => runKeyTest({
                  provider: primaryProvider,
                  apiKey: primaryKeyValue.trim(),
                  setStatus: setPrimaryStatus,
                  mutation: primaryTest,
                })}
              >
                {primaryTest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
                <span className="ml-1.5">Test</span>
              </Button>
            </div>
            {errors.primaryLlmApiKey && (
              <p className="text-sm text-red-400">{errors.primaryLlmApiKey.message}</p>
            )}
            {primaryStatus === 'success' && (
              <div className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Connected
              </div>
            )}
            {primaryStatus === 'error' && (
              <div className="flex items-center gap-1 text-xs text-red-500 dark:text-red-400">
                <XCircle className="h-3.5 w-3.5" /> Invalid Key
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="fallbackLlmApiKey" className="text-sm font-medium text-slate-700 dark:text-slate-300">Fallback Provider API Key</Label>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs capitalize text-slate-700 dark:bg-slate-700 dark:text-slate-300">{fallbackProvider || 'fallback'}</span>
            </div>
            <div className="inline-flex w-full items-stretch">
              <Input
                id="fallbackLlmApiKey"
                type="password"
                placeholder={
                  hasFallbackKey
                    ? 'Saved. Leave blank to keep; save blank to clear.'
                    : `Your ${fallbackProvider || 'fallback'} API key`
                }
                {...register('fallbackLlmApiKey', {
                  onChange: () => setFallbackStatus('idle'),
                })}
                disabled={mutation.isPending}
                className="h-11 flex-1 rounded-l-lg rounded-r-none border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-1 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
              />
              <Button
                type="button"
                disabled={!fallbackKeyValue.trim() || fallbackTest.isPending}
                className="h-11 shrink-0 rounded-l-none rounded-r-lg border border-l-0 border-slate-300 bg-slate-100 px-4 py-2.5 text-sm text-slate-700 transition-colors duration-200 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                onClick={() => runKeyTest({
                  provider: fallbackProvider,
                  apiKey: fallbackKeyValue.trim(),
                  setStatus: setFallbackStatus,
                  mutation: fallbackTest,
                })}
              >
                {fallbackTest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
                <span className="ml-1.5">Test</span>
              </Button>
            </div>
            {errors.fallbackLlmApiKey && (
              <p className="text-sm text-red-400">{errors.fallbackLlmApiKey.message}</p>
            )}
            {fallbackStatus === 'success' && (
              <div className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Connected
              </div>
            )}
            {fallbackStatus === 'error' && (
              <div className="flex items-center gap-1 text-xs text-red-500 dark:text-red-400">
                <XCircle className="h-3.5 w-3.5" /> Invalid Key
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-lg bg-slate-100 p-4 dark:bg-slate-800/50">
            <p className="mb-3 text-xs uppercase tracking-widest text-slate-500 dark:text-slate-500">
              Current Key Resolution
            </p>
            <KeyResolutionRow
              label="Primary"
              provider={primaryProvider}
              source={hasPrimaryKey ? 'personal' : 'org'}
            />
            <KeyResolutionRow
              label="Fallback"
              provider={fallbackProvider}
              source={hasFallbackKey ? 'personal' : 'org'}
            />
          </div>

          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm text-white transition-colors duration-200 hover:bg-indigo-500"
            >
              {mutation.isPending ? 'Saving...' : 'Save API Keys'}
            </Button>
            {(hasPrimaryKey || hasFallbackKey) && (
              <Button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ primaryLlmApiKey: '', fallbackLlmApiKey: '' })}
                className="border-none bg-transparent px-0 text-sm text-red-400 underline-offset-2 hover:bg-transparent hover:text-red-300 hover:underline"
              >
                Clear All Personal Keys
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function ProfilePage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') ?? 'account';

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileService.getProfile(),
  });

  if (isLoading) {
    return (
      <PageContainer title="My Profile" description="Manage your account and settings.">
        <div className="space-y-6 rounded-2xl bg-slate-50 p-4 sm:p-6 dark:bg-slate-950">
          <div className="animate-pulse space-y-6">
            <Card className="rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
              <CardContent className="space-y-4 p-6">
                <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-700"></div>
                <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-700"></div>
              </CardContent>
            </Card>
            <Card className="rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
              <CardContent className="space-y-4 p-6">
                <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-700"></div>
                <div className="h-10 w-full rounded bg-slate-200 dark:bg-slate-700"></div>
                <div className="h-10 w-full rounded bg-slate-200 dark:bg-slate-700"></div>
              </CardContent>
            </Card>
          </div>
        </div>
      </PageContainer>
    );
  }

  if (!profile) {
    return (
      <PageContainer title="My Profile" description="Manage your account and settings.">
        <div className="rounded-2xl bg-slate-50 p-4 sm:p-6 dark:bg-slate-950">
          <Card className="rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
            <CardContent className="p-6">
              <p className="text-center text-slate-600 dark:text-slate-400">Failed to load profile</p>
            </CardContent>
          </Card>
        </div>
      </PageContainer>
    );
  }

  const roleLabel = ROLE_LABELS[profile.role] ?? '-';

  return (
    <PageContainer title="My Profile" description="Manage your password, Jira integration, and personal LLM keys.">
      <ErrorBoundary>
        <div className="space-y-6 rounded-2xl bg-slate-50 p-4 sm:p-6 dark:bg-slate-950">


          <Tabs defaultValue={initialTab} className="space-y-6">
            <TabsList className="flex w-full flex-row items-center justify-start gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
              <TabsTrigger
                value="account"
                className="flex items-center gap-2 rounded-lg border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors data-[state=active]:rounded-lg data-[state=active]:border-indigo-500 data-[state=active]:bg-indigo-600/20 data-[state=active]:text-indigo-600 data-[state=active]:shadow-none hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:data-[state=active]:text-indigo-400 dark:hover:bg-slate-800/50 dark:hover:text-white"
              >
                <User className="h-4 w-4" /> Account
              </TabsTrigger>
              <TabsTrigger
                value="security"
                className="flex items-center gap-2 rounded-lg border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors data-[state=active]:rounded-lg data-[state=active]:border-indigo-500 data-[state=active]:bg-indigo-600/20 data-[state=active]:text-indigo-600 data-[state=active]:shadow-none hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:data-[state=active]:text-indigo-400 dark:hover:bg-slate-800/50 dark:hover:text-white"
              >
                <Lock className="h-4 w-4" /> Security
              </TabsTrigger>
              <TabsTrigger
                value="jira"
                className="flex items-center gap-2 rounded-lg border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors data-[state=active]:rounded-lg data-[state=active]:border-indigo-500 data-[state=active]:bg-indigo-600/20 data-[state=active]:text-indigo-600 data-[state=active]:shadow-none hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:data-[state=active]:text-indigo-400 dark:hover:bg-slate-800/50 dark:hover:text-white"
              >
                <Link2 className="h-4 w-4" /> Jira Integration
              </TabsTrigger>
              <TabsTrigger
                value="llm"
                className="flex items-center gap-2 rounded-lg border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors data-[state=active]:rounded-lg data-[state=active]:border-indigo-500 data-[state=active]:bg-indigo-600/20 data-[state=active]:text-indigo-600 data-[state=active]:shadow-none hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:data-[state=active]:text-indigo-400 dark:hover:bg-slate-800/50 dark:hover:text-white"
              >
                <BrainCircuit className="h-4 w-4" /> LLM API Keys
              </TabsTrigger>
            </TabsList>

            <div className="space-y-6">
              <TabsContent value="account" className="mt-0">
                <Card className="rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-slate-700/60 dark:bg-slate-900 dark:shadow-black/20">
                  <CardHeader>
                    <CardTitle className="text-slate-900 dark:text-white">Account Details</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6 p-6 pt-0">
                    <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap sm:justify-between">
                      <div className="flex items-center gap-4">
                        <div className="rounded-full ring-4 ring-indigo-500/40">
                          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xl font-bold text-white">
                            {getInitials(profile.name)}
                          </div>
                        </div>
                        <div>
                          <p className="text-lg font-semibold text-slate-900 dark:text-white">{profile.name}</p>
                          <p className="text-sm text-slate-600 dark:text-slate-400">{profile.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-indigo-500/30 bg-indigo-500/20 px-3 py-0.5 text-xs font-medium capitalize text-indigo-700 dark:text-indigo-300">
                          {roleLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/20 px-3 py-0.5 text-xs font-medium capitalize text-emerald-700 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                          {profile.status || 'active'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Profile 75% complete</span>
                        <span>75%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-300 dark:bg-slate-700">
                        <div className="h-1.5 w-3/4 rounded-full bg-indigo-500" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2 dark:border-slate-800">
                      <div>
                        <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-500">Member Since</p>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{formatDate(profile.createdAt)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-500">Last Updated</p>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{formatDate(profile.updatedAt)}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="security" className="mt-0">
                <ChangePasswordSection />
              </TabsContent>

              <TabsContent value="jira" className="mt-0">
                <JiraIntegrationSection hasJiraApiToken={profile.hasJiraApiToken} />
              </TabsContent>

              <TabsContent value="llm" className="mt-0">
                <LlmApiKeysSection
                  primaryProvider={profile.orgPrimaryProvider}
                  fallbackProvider={profile.orgFallbackProvider}
                  hasPrimaryKey={profile.hasPersonalPrimaryKey}
                  hasFallbackKey={profile.hasPersonalFallbackKey}
                />
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </ErrorBoundary>
    </PageContainer>
  );
}
