import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import Lightbox from 'yet-another-react-lightbox';
import 'yet-another-react-lightbox/styles.css';
import { ArrowDown, Calendar, Loader2, PanelRight, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useUiStore } from '@/store/ui.store';
import type { ChatDetailDto, ChatMediaItemDto, MessageCursor, MessageDto } from '@/lib/types';
import {
  avatarGradientClass,
  cn,
  dayKey,
  formatChatTypeLabel,
  formatDayLabel,
  getInitials,
} from '@/lib/utils';
import { ChatInfoPanel } from './ChatInfoPanel';
import { fitMediaBox, MessageBubble } from './MessageBubble';
import { Button } from './ui/button';
import { Input } from './ui/input';

const PAGE_LIMIT = 60;

function estimateMessageHeight(msg: MessageDto): number {
  if (msg.msgType === 'service') return 32;
  let h = 38;
  const lineChars = 54;
  if (msg.plainText) {
    const lines = msg.plainText
      .split('\n')
      .reduce((acc, ln) => acc + Math.max(1, Math.ceil(ln.length / lineChars)), 0);
    h += Math.max(1, lines) * 20;
  }
  if (msg.replyToMsgId) h += 46;
  if (msg.forwardedFrom) h += 18;
  for (const att of msg.attachments) {
    if (att.isMissing || !att.blobId) h += 48;
    else if (att.mediaType === 'photo') {
      h += fitMediaBox(att.width, att.height).height + 6;
    } else if (att.hasThumbnail) {
      h += fitMediaBox(att.width, att.height, 340, 320).height + 6;
    } else {
      h += 58;
    }
  }
  if (msg.inlineButtons && msg.inlineButtons.length > 0) {
    h += msg.inlineButtons.length * 37 + 4;
  }
  return h;
}

export function ChatViewer({
  chat,
  onDeleteChat,
  isDeleting,
}: {
  chat: ChatDetailDto;
  onDeleteChat: () => void;
  isDeleting: boolean;
}) {
  const isDark = useUiStore((s) => s.theme === 'dark');
  const { infoPanelOpen, toggleInfoPanel, setInfoPanelOpen } = useUiStore();

  const scrollRef = useRef<HTMLDivElement>(null);
  const prependAdjustRef = useRef<{ prevScrollHeight: number; prevScrollTop: number } | null>(null);
  const pendingScrollRef = useRef<{ type: 'bottom' } | { type: 'msgId'; telegramMsgId: string } | null>(null);

  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [hasNewer, setHasNewer] = useState(false);
  const [oldestCursor, setOldestCursor] = useState<MessageCursor | null>(null);
  const [newestCursor, setNewestCursor] = useState<MessageCursor | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [isLoadingNewer, setIsLoadingNewer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [jumpDateOpen, setJumpDateOpen] = useState(false);
  const [jumpDateValue, setJumpDateValue] = useState('');

  const [lightboxSlides, setLightboxSlides] = useState<Array<{ src: string; alt: string }>>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number>(-1);

  const loadingOlderRef = useRef(false);
  const loadingNewerRef = useRef(false);

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => messages[index].id,
    estimateSize: (index) => estimateMessageHeight(messages[index]),
    overscan: 14,
  });

  const windowPhotoSlides = useMemo(() => {
    const slides: Array<{ src: string; blobId: string; alt: string }> = [];
    for (const m of messages) {
      for (const att of m.attachments) {
        if (att.mediaType === 'photo' && att.blobId && !att.isMissing) {
          slides.push({
            src: `/api/media/${att.blobId}`,
            blobId: att.blobId,
            alt: att.originalFilename ?? 'Rasm',
          });
        }
      }
    }
    return slides;
  }, [messages]);

  const triggerHighlight = useCallback((telegramMsgId: string) => {
    setHighlightedMsgId(telegramMsgId);
    window.setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === telegramMsgId ? null : cur));
    }, 2300);
  }, []);

  const loadLatestWindow = useCallback(async () => {
    setIsInitialLoading(true);
    setError(null);
    try {
      const page = await api.chats.messages(chat.id, { limit: PAGE_LIMIT });
      setMessages(page.items);
      setHasOlder(page.hasOlder);
      setHasNewer(page.hasNewer);
      setOldestCursor(page.oldestCursor);
      setNewestCursor(page.newestCursor);
      pendingScrollRef.current = { type: 'bottom' };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xabarlarni yuklab bo‘lmadi');
    } finally {
      setIsInitialLoading(false);
    }
  }, [chat.id]);

  useEffect(() => {
    setMessages([]);
    setHighlightedMsgId(null);
    setLightboxIndex(-1);
    setJumpDateOpen(false);
    void loadLatestWindow();
  }, [loadLatestWindow]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (prependAdjustRef.current) {
      const { prevScrollHeight, prevScrollTop } = prependAdjustRef.current;
      const delta = el.scrollHeight - prevScrollHeight;
      el.scrollTop = prevScrollTop + delta;
      prependAdjustRef.current = null;
      return;
    }

    const pending = pendingScrollRef.current;
    if (!pending || messages.length === 0) return;

    if (pending.type === 'bottom') {
      pendingScrollRef.current = null;
      requestAnimationFrame(() => {
        virtualizer.scrollToIndex(messages.length - 1, { align: 'end' });
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      });
    } else if (pending.type === 'msgId') {
      const targetIdx = messages.findIndex((m) => m.telegramMsgId === pending.telegramMsgId);
      pendingScrollRef.current = null;
      if (targetIdx !== -1) {
        requestAnimationFrame(() => {
          virtualizer.scrollToIndex(targetIdx, { align: 'center' });
          triggerHighlight(pending.telegramMsgId);
        });
      }
    }
  }, [messages, virtualizer, triggerHighlight]);

  const loadOlder = useCallback(async () => {
    if (!hasOlder || !oldestCursor || loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    setIsLoadingOlder(true);
    try {
      const page = await api.chats.messages(chat.id, {
        limit: PAGE_LIMIT,
        beforeSentAt: oldestCursor.sentAt,
        beforeMsgId: oldestCursor.telegramMsgId,
      });
      const el = scrollRef.current;
      if (el && page.items.length > 0) {
        prependAdjustRef.current = {
          prevScrollHeight: el.scrollHeight,
          prevScrollTop: el.scrollTop,
        };
      }
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const fresh = page.items.filter((m) => !seen.has(m.id));
        return fresh.length > 0 ? [...fresh, ...prev] : prev;
      });
      setHasOlder(page.hasOlder);
      if (page.oldestCursor) setOldestCursor(page.oldestCursor);
    } finally {
      loadingOlderRef.current = false;
      setIsLoadingOlder(false);
    }
  }, [chat.id, hasOlder, oldestCursor]);

  const loadNewer = useCallback(async () => {
    if (!hasNewer || !newestCursor || loadingNewerRef.current) return;
    loadingNewerRef.current = true;
    setIsLoadingNewer(true);
    try {
      const page = await api.chats.messages(chat.id, {
        limit: PAGE_LIMIT,
        afterSentAt: newestCursor.sentAt,
        afterMsgId: newestCursor.telegramMsgId,
      });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const fresh = page.items.filter((m) => !seen.has(m.id));
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
      setHasNewer(page.hasNewer);
      if (page.newestCursor) setNewestCursor(page.newestCursor);
    } finally {
      loadingNewerRef.current = false;
      setIsLoadingNewer(false);
    }
  }, [chat.id, hasNewer, newestCursor]);

  const handleJumpToMessage = useCallback(
    async (telegramMsgId: string) => {
      const existingIdx = messages.findIndex((m) => m.telegramMsgId === telegramMsgId);
      if (existingIdx !== -1) {
        virtualizer.scrollToIndex(existingIdx, { align: 'center' });
        triggerHighlight(telegramMsgId);
        return;
      }

      setError(null);
      try {
        const page = await api.chats.messages(chat.id, {
          limit: PAGE_LIMIT,
          aroundMsgId: telegramMsgId,
        });
        setMessages(page.items);
        setHasOlder(page.hasOlder);
        setHasNewer(page.hasNewer);
        setOldestCursor(page.oldestCursor);
        setNewestCursor(page.newestCursor);
        pendingScrollRef.current = { type: 'msgId', telegramMsgId };
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Manba xabar topilmadi');
      }
    },
    [chat.id, messages, virtualizer, triggerHighlight],
  );

  const handleJumpToDate = useCallback(
    async (dateStr: string) => {
      if (!dateStr) return;
      setJumpDateOpen(false);
      setIsInitialLoading(true);
      setError(null);
      try {
        const page = await api.chats.messages(chat.id, {
          limit: PAGE_LIMIT,
          aroundDate: dateStr,
        });
        setMessages(page.items);
        setHasOlder(page.hasOlder);
        setHasNewer(page.hasNewer);
        setOldestCursor(page.oldestCursor);
        setNewestCursor(page.newestCursor);
        pendingScrollRef.current = page.anchorTelegramMsgId
          ? { type: 'msgId', telegramMsgId: page.anchorTelegramMsgId }
          : { type: 'bottom' };
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Tanlangan sanaga o‘tib bo‘lmadi');
      } finally {
        setIsInitialLoading(false);
      }
    },
    [chat.id],
  );

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(hasNewer || distanceFromBottom > 280);

    const vItems = virtualizer.getVirtualItems();
    if (vItems.length === 0) return;

    if (vItems[0].index < 8 && hasOlder && !loadingOlderRef.current) {
      void loadOlder();
    }
    if (vItems[vItems.length - 1].index > messages.length - 8 && hasNewer && !loadingNewerRef.current) {
      void loadNewer();
    }
  }, [hasOlder, hasNewer, loadOlder, loadNewer, messages.length, virtualizer]);

  const handleScrollToBottom = () => {
    if (hasNewer) {
      void loadLatestWindow();
      return;
    }
    if (messages.length > 0) {
      virtualizer.scrollToIndex(messages.length - 1, { align: 'end' });
    }
  };

  const handleOpenPhotoFromBubble = useCallback(
    (blobId: string) => {
      const idx = windowPhotoSlides.findIndex((s) => s.blobId === blobId);
      if (idx !== -1) {
        setLightboxSlides(windowPhotoSlides.map((s) => ({ src: s.src, alt: s.alt })));
        setLightboxIndex(idx);
      }
    },
    [windowPhotoSlides],
  );

  const handleOpenPhotoFromPanel = useCallback(
    (item: ChatMediaItemDto, allItems: ChatMediaItemDto[]) => {
      const photos = allItems.filter((x) => x.mediaType === 'photo');
      const idx = photos.findIndex((p) => p.attachmentId === item.attachmentId);
      if (idx !== -1) {
        setLightboxSlides(
          photos.map((p) => ({ src: `/api/media/${p.blobId}`, alt: p.originalFilename ?? 'Rasm' })),
        );
        setLightboxIndex(idx);
      }
    },
    [],
  );

  const vItems = virtualizer.getVirtualItems();
  const topVisibleDate =
    vItems.length > 0 && messages[vItems[0].index]
      ? formatDayLabel(messages[vItems[0].index].sentAt)
      : null;

  const minDate = chat.firstMessageAt ? chat.firstMessageAt.slice(0, 10) : undefined;
  const maxDate = chat.latestMessageAt ? chat.latestMessageAt.slice(0, 10) : undefined;

  return (
    <div className="flex h-full min-h-0">
      {/* Main Chat Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Authentic Telegram Chat Header */}
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-4">
          <button
            type="button"
            onClick={toggleInfoPanel}
            className="flex min-w-0 items-center gap-3 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-surface-hover cursor-pointer"
          >
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-semibold text-white shadow-sm',
                avatarGradientClass(chat.telegramChatId),
              )}
            >
              {getInitials(chat.title)}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[14.5px] font-semibold leading-tight text-foreground">
                {chat.title}
              </h1>
              <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground tabular-nums">
                {chat.messageCount.toLocaleString('en-US')} ta xabar · {formatChatTypeLabel(chat.type)}
              </p>
            </div>
          </button>

          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setJumpDateOpen((v) => !v)}
              title="Sanaga o‘tish"
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer',
                jumpDateOpen && 'bg-accent-soft text-accent',
              )}
            >
              <Calendar className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={toggleInfoPanel}
              title="Chat ma’lumoti va media"
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer',
                infoPanelOpen && 'bg-accent-soft text-accent',
              )}
            >
              <PanelRight className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={onDeleteChat}
              disabled={isDeleting}
              title="Chatni o‘chirish"
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-danger/15 hover:text-danger disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-[18px] w-[18px]" />
            </button>

            {jumpDateOpen && (
              <div className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-border bg-surface p-3.5 shadow-xl">
                <div className="mb-2 text-xs font-medium text-muted-foreground">
                  Sanaga sakrash ({minDate ?? '—'} — {maxDate ?? '—'})
                </div>
                <Input
                  type="date"
                  value={jumpDateValue}
                  min={minDate}
                  max={maxDate}
                  onChange={(e) => setJumpDateValue(e.target.value)}
                />
                <div className="mt-2.5 flex justify-end gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => setJumpDateOpen(false)}>
                    Bekor
                  </Button>
                  <Button
                    size="sm"
                    disabled={!jumpDateValue}
                    onClick={() => void handleJumpToDate(jumpDateValue)}
                  >
                    O‘tish
                  </Button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Telegram Wallpaper Canvas */}
        <div className="tg-wallpaper min-h-0 flex-1 overflow-hidden">
          {/* Sticky floating glass date pill */}
          {topVisibleDate && !isInitialLoading && (
            <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 -translate-x-1/2">
              <span className="tg-pill rounded-full px-3 py-[3px] text-[12px] font-medium shadow-sm">
                {topVisibleDate}
              </span>
            </div>
          )}

          {error && (
            <div className="absolute left-4 right-4 top-12 z-20 rounded-xl border border-danger/40 bg-surface px-3.5 py-2 text-xs text-danger shadow-lg">
              {error}
            </div>
          )}

          {isInitialLoading ? (
            <div className="flex h-full items-center justify-center">
              <div className="tg-pill flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium shadow-md">
                <Loader2 className="h-4 w-4 animate-spin" />
                Xabarlar yuklanmoqda...
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <span className="tg-pill rounded-full px-4 py-1.5 text-xs font-medium">
                Bu chatda xabarlar mavjud emas.
              </span>
            </div>
          ) : (
            <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto py-3">
              {isLoadingOlder && (
                <div className="mb-2 flex justify-center">
                  <span className="tg-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs shadow">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Eski xabarlar...
                  </span>
                </div>
              )}

              <div
                className="relative mx-auto w-full max-w-[820px]"
                style={{ height: virtualizer.getTotalSize() }}
              >
                {vItems.map((virtualRow) => {
                  const idx = virtualRow.index;
                  const msg = messages[idx];
                  const prev = idx > 0 ? messages[idx - 1] : null;
                  const next = idx < messages.length - 1 ? messages[idx + 1] : null;

                  const showDateDivider = !prev || dayKey(prev.sentAt) !== dayKey(msg.sentAt);
                  const nextStartsNewDay = !next || dayKey(next.sentAt) !== dayKey(msg.sentAt);

                  const isFirstInGroup =
                    showDateDivider ||
                    !prev ||
                    prev.msgType === 'service' ||
                    msg.msgType === 'service' ||
                    prev.sender?.id !== msg.sender?.id;

                  const isLastInGroup =
                    nextStartsNewDay ||
                    !next ||
                    next.msgType === 'service' ||
                    msg.msgType === 'service' ||
                    next.sender?.id !== msg.sender?.id;

                  return (
                    <div
                      key={virtualRow.key}
                      data-index={idx}
                      ref={virtualizer.measureElement}
                      className="absolute left-0 top-0 w-full"
                      style={{ transform: `translateY(${virtualRow.start}px)` }}
                    >
                      {showDateDivider && (
                        <div className="my-2.5 flex justify-center">
                          <span className="tg-pill rounded-full px-3 py-[2px] text-[12px] font-medium">
                            {formatDayLabel(msg.sentAt)}
                          </span>
                        </div>
                      )}
                      <MessageBubble
                        message={msg}
                        isFirstInGroup={isFirstInGroup}
                        isLastInGroup={isLastInGroup}
                        isDark={isDark}
                        highlighted={highlightedMsgId === msg.telegramMsgId}
                        onJumpToReply={(id) => void handleJumpToMessage(id)}
                        onOpenPhoto={handleOpenPhotoFromBubble}
                      />
                    </div>
                  );
                })}
              </div>

              {isLoadingNewer && (
                <div className="mt-2 flex justify-center">
                  <span className="tg-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs shadow">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Yangi xabarlar...
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Telegram floating scroll-to-bottom FAB */}
          {showScrollBottom && !isInitialLoading && (
            <button
              type="button"
              onClick={handleScrollToBottom}
              title={hasNewer ? 'Oxirgi xabarlarga qaytish' : 'Pastga tushish'}
              className="absolute bottom-5 right-5 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-border/50 bg-surface/95 text-muted-foreground shadow-lg backdrop-blur-sm transition-all hover:bg-surface-hover hover:text-foreground cursor-pointer"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Right Chat Info & Shared Media Panel */}
      {infoPanelOpen && (
        <div className="fixed inset-y-0 right-0 z-40 w-[320px] max-w-full shadow-2xl lg:static lg:z-auto lg:shadow-none">
          <ChatInfoPanel
            chat={chat}
            onClose={() => setInfoPanelOpen(false)}
            onJumpToMessage={(id) => void handleJumpToMessage(id)}
            onOpenMediaPhoto={handleOpenPhotoFromPanel}
            onDeleteChat={onDeleteChat}
            isDeleting={isDeleting}
          />
        </div>
      )}

      {/* Lightbox Photo Gallery */}
      <Lightbox
        open={lightboxIndex >= 0}
        index={lightboxIndex}
        close={() => setLightboxIndex(-1)}
        slides={lightboxSlides}
      />
    </div>
  );
}
