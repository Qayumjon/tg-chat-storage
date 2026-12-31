import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Archive, MessageSquare, Upload } from 'lucide-react';
import { api } from '@/lib/api';

export function HomePage() {
  const { data: chats = [] } = useQuery({
    queryKey: ['chats'],
    queryFn: () => api.chats.list(),
  });

  const totalMessages = chats.reduce((acc, c) => acc + c.messageCount, 0);

  return (
    <div className="tg-wallpaper flex h-full items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <span className="tg-pill rounded-full px-5 py-1.5 text-[14px] font-medium shadow-md">
          Ko‘rish uchun chap paneldan chatni tanlang
        </span>

        <div className="mt-2 grid w-full grid-cols-2 gap-3">
          <div className="tg-bubble-shadow rounded-2xl bg-surface/90 p-4 backdrop-blur-md">
            <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Archive className="h-4 w-4" />
            </div>
            <div className="text-xl font-semibold tabular-nums text-foreground">
              {chats.length}
            </div>
            <div className="text-xs text-muted-foreground">Saqlangan chatlar</div>
          </div>

          <div className="tg-bubble-shadow rounded-2xl bg-surface/90 p-4 backdrop-blur-md">
            <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div className="text-xl font-semibold tabular-nums text-foreground">
              {totalMessages.toLocaleString('en-US')}
            </div>
            <div className="text-xs text-muted-foreground">Jami xabarlar</div>
          </div>
        </div>

        <Link
          to="/import"
          className="mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-white shadow-lg transition-colors hover:bg-accent-hover"
        >
          <Upload className="h-4 w-4" />
          Eksport import qilish
        </Link>
      </div>
    </div>
  );
}
