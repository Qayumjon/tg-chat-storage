import { useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Bot, MessageSquare, Search, Users } from 'lucide-react';
import type { ChatDto } from '@/lib/types';
import { avatarColorClass, cn, formatShortDate, getInitials } from '@/lib/utils';
import { Input } from './ui/input';

function ChatTypeIcon({ type }: { type: string }) {
  if (type === 'bot_chat') return <Bot className="h-3 w-3 text-muted-foreground" />;
  if (type.includes('group') || type.includes('channel')) {
    return <Users className="h-3 w-3 text-muted-foreground" />;
  }
  return <MessageSquare className="h-3 w-3 text-muted-foreground" />;
}

export function ChatList({
  chats,
  isLoading,
  onNavigate,
}: {
  chats: ChatDto[];
  isLoading: boolean;
  onNavigate?: () => void;
}) {
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => c.title.toLowerCase().includes(q));
  }, [chats, filter]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="p-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Chatlardan qidirish..."
            className="pl-8"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {isLoading && (
          <div className="space-y-2 p-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-surface-elevated" />
            ))}
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="px-3 py-8 text-center text-xs text-muted-foreground">
            {chats.length === 0
              ? 'Hali chat yo‘q. Eksport faylini yuklang.'
              : 'Mos chat topilmadi.'}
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
                  'flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors',
                  isActive
                    ? 'bg-accent text-white'
                    : 'hover:bg-surface-elevated text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white',
                      isActive ? 'bg-white/20' : avatarColorClass(chat.telegramChatId),
                    )}
                  >
                    {getInitials(chat.title)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{chat.title}</span>
                      <span
                        className={cn(
                          'shrink-0 text-[11px]',
                          isActive ? 'text-white/80' : 'text-muted-foreground',
                        )}
                      >
                        {formatShortDate(chat.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 truncate text-xs',
                          isActive ? 'text-white/80' : 'text-muted-foreground',
                        )}
                      >
                        {!isActive && <ChatTypeIcon type={chat.type} />}
                        {chat.type}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-1.5 py-px text-[11px] font-medium tabular-nums',
                          isActive
                            ? 'bg-white/20 text-white'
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
