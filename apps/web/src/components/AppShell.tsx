import { Link, Outlet, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, LogOut, Menu, Moon, Sun, Upload, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useUiStore } from '@/store/ui.store';
import { cn } from '@/lib/utils';
import { ChatList } from './ChatList';
import { Button } from './ui/button';

export function AppShell({ userEmail }: { userEmail: string }) {
  const location = useLocation();
  const qc = useQueryClient();
  const { theme, toggleTheme, sidebarOpen, toggleSidebar, setSidebarOpen } = useUiStore();

  const { data: chats = [], isLoading } = useQuery({
    queryKey: ['chats'],
    queryFn: () => api.chats.list(),
  });

  const handleLogout = async () => {
    await api.auth.logout();
    qc.clear();
    window.location.href = '/login';
  };

  return (
    <div className="flex h-full overflow-hidden bg-background text-foreground">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[300px] shrink-0 flex-col border-r border-border bg-surface transition-transform duration-200 md:static md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-3.5 py-3">
          <Link to="/" className="flex items-center gap-2.5 text-foreground">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
              <Archive className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold leading-none">TG Archive</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground truncate max-w-[170px]">
                {userEmail}
              </div>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <ChatList
          chats={chats}
          isLoading={isLoading}
          onNavigate={() => {
            if (window.innerWidth < 768) setSidebarOpen(false);
          }}
        />

        <div className="flex items-center gap-1.5 border-t border-border p-2.5">
          <Link
            to="/import"
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
              location.pathname === '/import'
                ? 'bg-accent text-white'
                : 'bg-surface-elevated text-foreground hover:bg-border/40 border border-border',
            )}
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </Link>
          <Button
            variant="secondary"
            size="icon"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Yorug‘ mavzu' : 'Qorong‘i mavzu'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void handleLogout()} title="Chiqish">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex items-center border-b border-border bg-surface px-3 py-2 md:hidden">
          <Button variant="ghost" size="icon" onClick={toggleSidebar}>
            <Menu className="h-4 w-4" />
          </Button>
          <span className="ml-2 text-sm font-semibold">TG Archive</span>
        </div>
        <div className="min-h-0 flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
