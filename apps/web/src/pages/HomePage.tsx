import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Archive, MessageSquare, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { Card } from '@/components/ui/primitives';

export function HomePage() {
  const { data: chats = [] } = useQuery({
    queryKey: ['chats'],
    queryFn: () => api.chats.list(),
  });

  const totalMessages = chats.reduce((acc, c) => acc + c.messageCount, 0);

  return (
    <div className="flex h-full overflow-y-auto p-6">
      <div className="mx-auto flex w-full max-w-2xl flex-col justify-center gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Telegram Chat Archive</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Chap paneldan chatni tanlang yoki Telegram Desktop eksportini (`.zip` / `result.json`) yuklang.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Archive className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-semibold tabular-nums">{chats.length}</div>
                <div className="text-xs text-muted-foreground">Saqlangan chatlar</div>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-semibold tabular-nums">
                  {totalMessages.toLocaleString('en-US')}
                </div>
                <div className="text-xs text-muted-foreground">Jami xabarlar</div>
              </div>
            </div>
          </Card>
        </div>

        <Card className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div>
            <div className="text-sm font-semibold">Yangi eksport yuklash</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Telegram Desktop: `⋮` → Export chat history → JSON → papkani ZIP qilib yuklang.
            </div>
          </div>
          <Link
            to="/import"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <Upload className="h-4 w-4" />
            Import sahifasi
          </Link>
        </Card>
      </div>
    </div>
  );
}
