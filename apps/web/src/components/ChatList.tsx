import { useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Bot, MessageSquare, Users } from 'lucide-react';
import type { ChatDto } from '@/lib/types';
import {
  avatarGradientClass,
  cn,
  formatChatTypeLabel,
  formatShortDate,
  getInitials,
} from '@/lib/utils';

type FolderFilter = 'all' | 'bot' | 'group' | 'personal';

function ChatTypeBadgeIcon({ type, active }: { type: string; active: boolean }) {
  const cls = cn('h-3.5 w-3.5 shrink-0', active ? 'text-white/85' : 'text-muted-foreground');
  if (type === 'bot_chat') return <Bot className={cls} />;
  if (type.includes('group') || type.includes('channel')) return <Users className={cls} />;
  return <MessageSquare className={cls} />;
}

export function ChatList({
  chats,
  isLoading,
  searchQuery,
  onNavigate,
}: {
  chats: ChatDto[];
  isLoading: boolean;
  searchQuery: string;
  onNavigate?: () => void;
}) {
  const [folder, setFolder] = useState<FolderFilter>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats.filter((c) => {
      if (folder === 'bot' && c.type !== 'bot_chat') return false;
      if (folder === 'group' && !c.type.includes('group') && !c.type.includes('channel')) return false;
      if (folder === 'personal' && c.type !== 'personal_chat' && c.type !== 'saved_messages') return false;
      if (q && !c.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [chats, searchQuery, folder]);

  const folders: Array<{ id: FolderFilter; label: string }> = [
    { id: 'all', label: 'Hammasi' },
    { id: 'personal', label: 'Shaxsiy' },
    { id: 'group', label: 'Guruh' },
    { id: 'bot', label: 'Bot' },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Telegram-style Folder Tabs */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2.5 pt-1">
        {folders.map((f) => {
          const active = folder === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFolder(f.id)}
              className={cn(
                'relative px-2.5 pb-2 pt-1.5 text-[12.5px] font-medium transition-colors cursor-pointer',
                active ? 'text-accent' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {f.label}
              {active && (
                <span className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-t-full bg-accent" />
              )}
            </button>
          );
        })}
      </div>

      {/* Chat Rows */}
      <div className="flex-1 overflow-y-auto px-1.5 py-1.5">
        {isLoading && (
          <div className="space-y-1.5 p-1.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <div className="h-[46px] w-[46px] shrink-0 animate-pulse rounded-full bg-surface-elevated" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-surface-elevated" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-surface-elevated" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="px-4 py-10 text-center text-xs text-muted-foreground">
            {chats.length === 0
              ? 'Hali chat yo‘q. Menyu → Import orqali eksport yuklang.'
              : 'Bu bo‘limda mos chat topilmadi.'}
          </div>
        )}

        <div className="space-y-0.5">
          {filtered.map((chat) => (
            <NavLink
              key={chat.id}
              to={`/chats/${chat.id}`}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors',
                  isActive
                    ? 'bg-chat-active text-white'
                    : 'text-foreground hover:bg-surface-hover',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={cn(
                      'flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[14px] font-semibold text-white select-none',
                      avatarGradientClass(chat.telegramChatId),
                      isActive && 'ring-2 ring-white/25',
                    )}
                  >
                    {getInitials(chat.title)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-semibold leading-tight">
                        {chat.title}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-[11px] tabular-nums',
                          isActive ? 'text-white/80' : 'text-muted-foreground',
                        )}
                      >
                        {formatShortDate(chat.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'inline-flex min-w-0 items-center gap-1 text-[12.5px]',
                          isActive ? 'text-white/85' : 'text-muted-foreground',
                        )}
                      >
                        <ChatTypeBadgeIcon type={chat.type} active={isActive} />
                        <span className="truncate">{formatChatTypeLabel(chat.type)}</span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-1.5 py-[1px] text-[11px] font-semibold tabular-nums',
                          isActive
                            ? 'bg-white/25 text-white'
                            : 'bg-surface-elevated text-muted-foreground',
                        )}
                      >
                        {chat.messageCount.toLocaleString('en-US')}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  );
}
