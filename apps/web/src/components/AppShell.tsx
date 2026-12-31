import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, LogOut, Menu, Moon, Search, Sun, Upload, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useUiStore } from '@/store/ui.store';
import { avatarGradientClass, cn, getInitials } from '@/lib/utils';
import { ChatList } from './ChatList';

export function AppShell({ userEmail }: { userEmail: string }) {
  const location = useLocation();
  const qc = useQueryClient();
  const { theme, toggleTheme, sidebarOpen, toggleSidebar, setSidebarOpen } = useUiStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: chats = [], isLoading } = useQuery({
    queryKey: ['chats'],
    queryFn: () => api.chats.list(),
  });

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await api.auth.logout();
    qc.clear();
    window.location.href = '/login';
  };

  return (
    <div className="flex h-full overflow-hidden bg-background text-foreground">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/45 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (authentic Telegram Desktop column) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[320px] shrink-0 flex-col border-r border-border bg-surface transition-transform duration-200 md:static md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Top Search + Hamburger Menu */}
        <div className="relative flex h-[56px] shrink-0 items-center gap-2 px-3">
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title="Menyu"
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            {menuOpen && (
              <div className="absolute left-0 top-11 z-50 w-64 overflow-hidden rounded-2xl border border-border bg-surface py-1.5 shadow-2xl">
                <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-semibold text-white',
                      avatarGradientClass(userEmail),
                    )}
                  >
                    {getInitials(userEmail)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-semibold text-foreground">
                      TG Archive
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{userEmail}</div>
                  </div>
                </div>

                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-3 px-4 py-2.5 text-[13.5px] transition-colors hover:bg-surface-hover',
                    location.pathname === '/' && 'text-accent font-medium',
                  )}
                >
                  <Archive className="h-4 w-4 text-muted-foreground" />
                  Bosh sahifa
                </Link>

                <Link
                  to="/import"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-3 px-4 py-2.5 text-[13.5px] transition-colors hover:bg-surface-hover',
                    location.pathname === '/import' && 'text-accent font-medium',
                  )}
                >
                  <Upload className="h-4 w-4 text-muted-foreground" />
                  Eksport import qilish
                </Link>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-[13.5px] transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    {theme === 'dark' ? (
                      <Moon className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <Sun className="h-4 w-4 text-muted-foreground" />
                    )}
                    {theme === 'dark' ? 'Tungi rejim' : 'Kunduzgi rejim'}
                  </span>
                  <span
                    className={cn(
                      'flex h-5 w-9 items-center rounded-full p-0.5 transition-colors',
                      theme === 'dark' ? 'bg-accent justify-end' : 'bg-border justify-start',
                    )}
                  >
                    <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
                  </span>
                </button>

                <div className="my-1 border-t border-border/70" />

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-[13.5px] text-danger transition-colors hover:bg-danger/10 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Chiqish
                </button>
              </div>
            )}
          </div>

          {/* Rounded pill search bar */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Qidirish"
              className="h-9 w-full rounded-full bg-surface-elevated pl-9 pr-8 text-[13.5px] text-foreground placeholder:text-muted-foreground outline-none transition-shadow focus:ring-2 focus:ring-accent/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover md:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ChatList
          chats={chats}
          isLoading={isLoading}
          searchQuery={searchQuery}
          onNavigate={() => {
            if (window.innerWidth < 768) setSidebarOpen(false);
          }}
        />
      </aside>

      {/* Main Content */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-border bg-surface px-3 md:hidden">
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold">TG Archive</span>
        </div>
        <div className="min-h-0 flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
