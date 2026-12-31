import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { Toaster } from 'sonner';
import { AuthProvider } from './providers/AuthProvider';
import { BrandingProvider } from './providers/BrandingProvider';
import { ThemeProvider } from './providers/ThemeProvider';
import { SocketProvider } from './providers/SocketProvider';
import { NotificationProvider } from './providers/NotificationProvider';
import { ChatbotProvider } from './providers/ChatbotProvider';
import { MobileNavProvider } from './providers/MobileNavProvider';
import { SidebarProvider } from './providers/SidebarProvider';
import { FeatureFlagsProvider } from './providers/FeatureFlagsProvider';
import { AppShell } from './components/layout/AppLayout';
import { AdminLayout } from './components/admin/AdminLayout';
import { SessionTimeout } from './components/shared/SessionTimeout';
import { ProtectedRoute } from './components/shared/ProtectedRoute';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ChangePasswordPage } from './pages/auth/ChangePasswordPage';
import { DashboardPage, CoverageIntelligencePage } from './apps/dashboard/routes';
import { JiraTicketsPage, HITLWorkbenchPage, GenerationQueuePage, TestCasesPage, ExportsPage } from './apps/workspace/routes';
import { ChatbotPage } from './apps/assistant/routes';
import {
  AuditPage,
  UserActivityAuditPage,
  ConfigurationAuditPage,
  ExportsAuditPage,
  TemplateAuditPage,
  ScoringConfigAuditPage,
} from './apps/audit/routes';
import { UsersPage, JiraPage, LLMPage, BudgetPage, TokenUsagePage, FlagsPage, BrandingPage } from './apps/admin/routes';
import { QualityRulesPage } from './pages/quality-rules/QualityRulesPage';
import { MonitoringPage } from './apps/monitoring/routes';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AppLauncherPage } from './pages/launcher/AppLauncherPage';
import { queryClient } from './config/query-client';

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider defaultTheme="system" storageKey="reqforge-theme">
        <QueryClientProvider client={queryClient}>
          <BrandingProvider>
          <FeatureFlagsProvider>
            <SocketProvider>
              <NotificationProvider>
                <ChatbotProvider>
                  <MobileNavProvider>
                    <SidebarProvider>
                    <BrowserRouter>
                      <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
            
            <Route element={<ProtectedRoute />}>
              {/* App launcher — full screen, no sidebar */}
              <Route path="/apps" element={<AppLauncherPage />} />

              <Route element={<AppShell />}>
                <Route path="/" element={<Navigate to="/apps" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/jira-tickets" element={<JiraTicketsPage />} />
                <Route path="/quality-rules" element={<QualityRulesPage />} />
                <Route path="/admin/rule-engine" element={<Navigate to="/quality-rules" replace />} />
                <Route path="/coverage" element={<CoverageIntelligencePage />} />
                <Route path="/generation-queue" element={<GenerationQueuePage />} />
                <Route path="/test-cases" element={<TestCasesPage />} />
                <Route path="/exports" element={<ExportsPage />} />
                <Route path="/chatbot" element={<ChatbotPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/hitl" element={<HITLWorkbenchPage />} />

                {/* Admin-only standalone routes (no AdminLayout) */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/audit" element={<AuditPage />} />
                  <Route path="/audit/user-activity" element={<UserActivityAuditPage />} />
                  <Route path="/audit/configuration" element={<ConfigurationAuditPage />} />
                  <Route path="/audit/exports" element={<ExportsAuditPage />} />
                  <Route path="/audit/templates" element={<TemplateAuditPage />} />
                  <Route path="/audit/scoring-config" element={<ScoringConfigAuditPage />} />
                  <Route path="/admin/token-usage" element={<TokenUsagePage />} />
                  <Route path="/monitoring" element={<MonitoringPage />} />
                </Route>

                {/* Lead BAs set up projects and people. Only admins see the Jira account. */}
                <Route element={<ProtectedRoute allowedRoles={['admin', 'qa_lead']} />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin/jira" element={<JiraPage />} />
                    <Route path="/admin/users" element={<UsersPage />} />
                    <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
                  </Route>
                </Route>

                {/* Admin Console — with AdminLayout sub-nav */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin/llm" element={<LLMPage />} />
                    <Route path="/admin/budget" element={<BudgetPage />} />
                    <Route path="/admin/flags" element={<FlagsPage />} />
                    <Route path="/admin/branding" element={<BrandingPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
                      </Routes>
                      <SessionTimeout />
                      <Toaster position="bottom-right" richColors />
                    </BrowserRouter>
                    </SidebarProvider>
                  </MobileNavProvider>
                </ChatbotProvider>
              </NotificationProvider>
            </SocketProvider>
          </FeatureFlagsProvider>
          </BrandingProvider>
          <ReactQueryDevtools initialIsOpen={false} />
        </QueryClientProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
