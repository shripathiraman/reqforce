import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { MobileNav } from './MobileNav';
import { BottomNav } from './BottomNav';
import { FloatingChatbot } from '@/components/shared/FloatingChatbot';
import { useChatbot } from '@/providers/ChatbotProvider';
import { TooltipProvider } from '@/components/ui/tooltip';

export function AppShell() {
  const { isOpen, sessionId, close } = useChatbot();

  return (
    <TooltipProvider>
      <div className="flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950">
        <Sidebar />
        <MobileNav />

        <div
          className="flex flex-1 flex-col min-w-0 overflow-hidden transition-all duration-200"
        >
          <TopBar />
          <main
            className="flex-1 overflow-y-auto p-6 pb-20 md:pb-6"
            id="main-content"
          >
            <Outlet />
          </main>
        </div>

        <BottomNav />

        {/* Floating Chatbot Widget */}
        {isOpen && sessionId && (
          <FloatingChatbot sessionId={sessionId} onClose={close} />
        )}
      </div>
    </TooltipProvider>
  );
}
