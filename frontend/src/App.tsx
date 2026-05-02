import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { Toaster } from 'sonner';
import { AuthProvider } from './providers/AuthProvider';
import { ThemeProvider } from './providers/ThemeProvider';
import { SocketProvider } from './providers/SocketProvider';
import { NotificationProvider } from './providers/NotificationProvider';
import { ChatbotProvider } from './providers/ChatbotProvider';
import { MobileNavProvider } from './providers/MobileNavProvider';
import { SidebarProvider } from './providers/SidebarProvider';
import { FeatureFlagsProvider } from './providers/FeatureFlagsProvider';
import { AppShell } from './components/layout/AppLayout';
import { AdminLayout } from './components/admin/AdminLayout';
import { ProtectedRoute } from './components/shared/ProtectedRoute';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ChangePasswordPage } from './pages/auth/ChangePasswordPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { JiraTicketsPage } from './pages/jira-tickets/JiraTicketsPage';
import { GenerationQueuePage } from './pages/generation-queue/GenerationQueuePage';
import { TestCasesPage } from './pages/test-cases/TestCasesPage';
import { ExportsPage } from './pages/exports/ExportsPage';
import { ChatbotPage } from './pages/chatbot/ChatbotPage';
import { AuditPage } from './pages/audit/AuditPage';
import { UsersPage } from './pages/admin/users/UsersPage';
import { JiraPage } from './pages/admin/jira/JiraPage';
import { LLMPage } from './pages/admin/llm/LlmOrchestrationPage';
import { BudgetPage } from './pages/admin/budget/BudgetPage';
import { TokenUsagePage } from './pages/admin/token-usage/TokenUsagePage';
import { FlagsPage } from './pages/admin/flags/FlagsPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { ProjectScoringConfigPage } from './pages/admin/jira/ProjectScoringConfigPage';
import { CoverageIntelligencePage } from './pages/coverage/CoverageIntelligencePage';
import { ProfilePage } from './pages/ProfilePage';
import { queryClient } from './config/query-client';

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider defaultTheme="system" storageKey="reqforge-theme">
        <QueryClientProvider client={queryClient}>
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
              <Route element={<AppShell />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/jira-tickets" element={<JiraTicketsPage />} />
                <Route path="/coverage" element={<CoverageIntelligencePage />} />
                <Route path="/generation-queue" element={<GenerationQueuePage />} />
                <Route path="/test-cases" element={<TestCasesPage />} />
                <Route path="/exports" element={<ExportsPage />} />
                <Route path="/chatbot" element={<ChatbotPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                
                {/* Audit — Admin only */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/audit" element={<AuditPage />} />
                </Route>
                
                {/* Admin Routes */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin/users" element={<UsersPage />} />
                    <Route path="/admin/jira" element={<JiraPage />} />
                    <Route path="/admin/jira/:projectId/scoring-config" element={<ProjectScoringConfigPage />} />
                    <Route path="/admin/llm" element={<LLMPage />} />
                    <Route path="/admin/budget" element={<BudgetPage />} />
                    <Route path="/admin/token-usage" element={<TokenUsagePage />} />
                    <Route path="/admin/flags" element={<FlagsPage />} />
                    <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
                  </Route>
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
                      </Routes>
                      <Toaster position="bottom-right" richColors />
                    </BrowserRouter>
                    </SidebarProvider>
                  </MobileNavProvider>
                </ChatbotProvider>
              </NotificationProvider>
            </SocketProvider>
          </FeatureFlagsProvider>
          <ReactQueryDevtools initialIsOpen={false} />
        </QueryClientProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
