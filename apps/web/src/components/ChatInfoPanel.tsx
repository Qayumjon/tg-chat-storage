import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Film, Hash, Image as ImageIcon, Info, MessageSquare, Play, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { ChatDetailDto, ChatMediaItemDto } from '@/lib/types';
import {
  avatarGradientClass,
  cn,
  formatChatTypeLabel,
  formatDuration,
  formatFullDate,
  getInitials,
} from '@/lib/utils';

export function ChatInfoPanel({
  chat,
  onClose,
  onJumpToMessage,
  onOpenMediaPhoto,
  onDeleteChat,
  isDeleting,
}: {
  chat: ChatDetailDto;
  onClose: () => void;
  onJumpToMessage: (telegramMsgId: string) => void;
  onOpenMediaPhoto: (item: ChatMediaItemDto, allItems: ChatMediaItemDto[]) => void;
  onDeleteChat: () => void;
  isDeleting: boolean;
}) {
  const [tab, setTab] = useState<'info' | 'media'>('info');
  const [mediaKind, setMediaKind] = useState<'all' | 'photo' | 'video'>('all');

  const { data: mediaData, isLoading: mediaLoading } = useQuery({
    queryKey: ['chat-media', chat.id, mediaKind],
    queryFn: () => api.chats.media(chat.id, { kind: mediaKind, limit: 90 }),
    enabled: tab === 'media',
  });

  const mediaItems = mediaData?.items ?? [];

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-l border-border bg-surface sm:w-[320px]">
      {/* Header */}
      <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-border px-4">
        <span className="text-[15px] font-semibold text-foreground">Chat ma’lumoti</span>
        <button
          type="button"
          onClick={onClose}
          title="Yopish"
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Hero Profile */}
      <div className="flex flex-col items-center border-b border-border px-5 py-6 text-center">
        <div
          className={cn(
            'mb-3.5 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br text-2xl font-semibold text-white shadow-md',
            avatarGradientClass(chat.telegramChatId),
          )}
        >
          {getInitials(chat.title)}
        </div>
        <h2 className="text-[17px] font-semibold leading-snug text-foreground break-words max-w-full">
          {chat.title}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
          {chat.messageCount.toLocaleString('en-US')} ta xabar · {formatChatTypeLabel(chat.type)}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex shrink-0 border-b border-border px-2">
        <button
          type="button"
          onClick={() => setTab('info')}
          className={cn(
            'relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium transition-colors cursor-pointer',
            tab === 'info' ? 'text-accent' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Info className="h-3.5 w-3.5" />
          Umumiy
          {tab === 'info' && (
            <span className="absolute bottom-0 left-4 right-4 h-[2.5px] rounded-t-full bg-accent" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('media')}
          className={cn(
            'relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium transition-colors cursor-pointer',
            tab === 'media' ? 'text-accent' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          Media
          {tab === 'media' && (
            <span className="absolute bottom-0 left-4 right-4 h-[2.5px] rounded-t-full bg-accent" />
          )}
        </button>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'info' ? (
          <div className="divide-y divide-border/70">
            <div className="space-y-4 px-5 py-4">
              <div className="flex items-start gap-3">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <div className="text-[13.5px] font-medium text-foreground tabular-nums">
                    {chat.messageCount.toLocaleString('en-US')}
                  </div>
                  <div className="text-xs text-muted-foreground">Jami saqlangan xabarlar</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <div className="text-[13.5px] font-medium text-foreground">
                    {formatFullDate(chat.firstMessageAt)} — {formatFullDate(chat.latestMessageAt)}
                  </div>
                  <div className="text-xs text-muted-foreground">Xabarlar oralig‘i</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Hash className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <div className="text-[13.5px] font-mono text-foreground break-all">
                    {chat.telegramChatId}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Telegram Chat ID · Manba: {chat.source}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={onDeleteChat}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-danger transition-colors hover:bg-danger/10 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                Chatni arxivdan o‘chirish
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3">
            {/* Media Kind Chips */}
            <div className="mb-3 flex gap-1.5">
              {(
                [
                  { id: 'all', label: 'Hammasi' },
                  { id: 'photo', label: 'Rasmlar' },
                  { id: 'video', label: 'Video' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setMediaKind(chip.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                    mediaKind === chip.id
                      ? 'bg-accent text-white'
                      : 'bg-surface-elevated text-muted-foreground hover:text-foreground',
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {mediaLoading ? (
              <div className="grid grid-cols-3 gap-1">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="aspect-square animate-pulse rounded-md bg-surface-elevated" />
                ))}
              </div>
            ) : mediaItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-muted-foreground">
                <ImageIcon className="mb-2 h-8 w-8 opacity-40" />
                Saqlangan media topilmadi.
                <span className="mt-1 opacity-75">
                  Media fayllar chiqishi uchun eksportni `.zip` qilib yuklang.
                </span>
              </div>
            ) : (
              <>
                <div className="mb-2 text-[11px] text-muted-foreground tabular-nums">
                  {mediaData?.totalCount.toLocaleString('en-US')} ta fayl
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {mediaItems.map((item) => {
                    const isPhoto = item.mediaType === 'photo';
                    return (
                      <div
                        key={item.attachmentId}
                        className="group relative aspect-square overflow-hidden rounded-md bg-surface-elevated"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isPhoto) {
                              onOpenMediaPhoto(item, mediaItems);
                            } else {
                              onJumpToMessage(item.telegramMsgId);
                            }
                          }}
                          className="block h-full w-full cursor-pointer"
                        >
                          {item.hasThumbnail || isPhoto ? (
                            <img
                              src={`/api/media/${item.blobId}/thumb`}
                              alt={item.originalFilename ?? 'Media'}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                              <Film className="h-5 w-5" />
                            </div>
                          )}
                          {!isPhoto && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                              <Play className="h-5 w-5 fill-white text-white drop-shadow" />
                            </div>
                          )}
                          {item.durationSec !== null && item.durationSec > 0 && (
                            <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1 py-px text-[10px] font-medium text-white tabular-nums">
                              {formatDuration(item.durationSec)}
                            </span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
