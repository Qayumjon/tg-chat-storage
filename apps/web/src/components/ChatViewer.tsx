import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import Lightbox from 'yet-another-react-lightbox';
import 'yet-another-react-lightbox/styles.css';
import { ArrowDown, Calendar, Loader2, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { ChatDetailDto, MessageCursor, MessageDto } from '@/lib/types';
import { dayKey, formatDayLabel } from '@/lib/utils';
import { MessageBubble } from './MessageBubble';
import { Button } from './ui/button';
import { Input } from './ui/input';

const PAGE_LIMIT = 60;

function estimateMessageHeight(msg: MessageDto): number {
  if (msg.msgType === 'service') return 36;
  let h = 58;
  const lineChars = 62;
  const lines = msg.plainText
    .split('\n')
    .reduce((acc, ln) => acc + Math.max(1, Math.ceil(ln.length / lineChars)), 0);
  h += Math.max(1, lines) * 20;
  if (msg.replyToMsgId) h += 46;
  if (msg.forwardedFrom) h += 18;
  for (const att of msg.attachments) {
    if (att.isMissing || !att.blobId) h += 48;
    else if (att.mediaType === 'photo') {
      const rw = att.width && att.width > 0 ? att.width : 320;
      const rh = att.height && att.height > 0 ? att.height : 220;
      const scale = Math.min(340 / rw, 400 / rh, 1);
      h += Math.max(90, Math.round(rh * scale)) + 10;
    } else {
      h += 190;
    }
  }
  if (msg.inlineButtons && msg.inlineButtons.length > 0) {
    h += msg.inlineButtons.length * 36;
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

  const photoSlides = useMemo(() => {
    const slides: Array<{ src: string; blobId: string; title: string }> = [];
    for (const m of messages) {
      for (const att of m.attachments) {
        if (att.mediaType === 'photo' && att.blobId && !att.isMissing) {
          slides.push({
            src: `/api/media/${att.blobId}`,
            blobId: att.blobId,
            title: att.originalFilename ?? 'Rasm',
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
    }, 2200);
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
    void loadLatestWindow();
  }, [loadLatestWindow]);

  // Execute prepend scroll restoration & anchor jumps right after DOM commit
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

  const handleJumpToReply = useCallback(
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
    setShowScrollBottom(hasNewer || distanceFromBottom > 320);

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

  const handleOpenPhoto = useCallback(
    (blobId: string) => {
      const idx = photoSlides.findIndex((s) => s.blobId === blobId);
      if (idx !== -1) setLightboxIndex(idx);
    },
    [photoSlides],
  );

  const vItems = virtualizer.getVirtualItems();
  const topVisibleDate =
    vItems.length > 0 && messages[vItems[0].index]
      ? formatDayLabel(messages[vItems[0].index].sentAt)
      : null;

  const minDate = chat.firstMessageAt ? chat.firstMessageAt.slice(0, 10) : undefined;
  const maxDate = chat.latestMessageAt ? chat.latestMessageAt.slice(0, 10) : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Chat header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-foreground">{chat.title}</h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {chat.messageCount.toLocaleString('en-US')} ta xabar · {chat.type}
          </p>
        </div>

        <div className="relative flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setJumpDateOpen((v) => !v)}
            title="Sana bo‘yicha sakrash"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sanaga o‘tish</span>
          </Button>
          <Button
            variant="danger"
            size="icon"
            onClick={onDeleteChat}
            disabled={isDeleting}
            title="Chatni o‘chirish"
          >
            <Trash2 className="h-4 w-4" />
          </Button>

          {jumpDateOpen && (
            <div className="absolute right-0 top-11 z-30 w-64 rounded-xl border border-border bg-surface p-3 shadow-lg">
              <div className="mb-2 text-xs font-medium text-muted-foreground">
                Sana tanlang ({minDate ?? '—'} — {maxDate ?? '—'})
              </div>
              <Input
                type="date"
                value={jumpDateValue}
                min={minDate}
                max={maxDate}
                onChange={(e) => setJumpDateValue(e.target.value)}
              />
              <div className="mt-2 flex justify-end gap-1.5">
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

      {/* Canvas */}
      <div className="relative min-h-0 flex-1 chat-canvas-pattern">
        {/* Sticky floating date badge */}
        {topVisibleDate && !isInitialLoading && (
          <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 -translate-x-1/2">
            <span className="rounded-full border border-border/60 bg-surface/90 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur-sm">
              {topVisibleDate}
            </span>
          </div>
        )}

        {error && (
          <div className="absolute left-4 right-4 top-12 z-20 rounded-lg border border-danger/40 bg-surface px-3 py-2 text-xs text-danger shadow">
            {error}
          </div>
        )}

        {isInitialLoading ? (
          <div className="flex h-full items-center justify-center">
            <div className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm text-muted-foreground shadow">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              Xabarlar yuklanmoqda...
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Bu chatda xabarlar mavjud emas.
          </div>
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="h-full overflow-y-auto py-4"
          >
            {isLoadingOlder && (
              <div className="mb-2 flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-xs text-muted-foreground shadow">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                  Eski xabarlar...
                </span>
              </div>
            )}

            <div
              className="relative mx-auto w-full max-w-4xl"
              style={{ height: virtualizer.getTotalSize() }}
            >
              {vItems.map((virtualRow) => {
                const msg = messages[virtualRow.index];
                const prev = virtualRow.index > 0 ? messages[virtualRow.index - 1] : null;
                const showDateDivider =
                  !prev || dayKey(prev.sentAt) !== dayKey(msg.sentAt);
                const showSender =
                  showDateDivider ||
                  !prev ||
                  prev.msgType === 'service' ||
                  prev.sender?.id !== msg.sender?.id;

                return (
                  <div
                    key={virtualRow.key}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    className="absolute left-0 top-0 w-full"
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                  >
                    {showDateDivider && (
                      <div className="my-2.5 flex justify-center">
                        <span className="rounded-full border border-border/50 bg-surface/85 px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm">
                          {formatDayLabel(msg.sentAt)}
                        </span>
                      </div>
                    )}
                    <MessageBubble
                      message={msg}
                      showSender={showSender}
                      highlighted={highlightedMsgId === msg.telegramMsgId}
                      onJumpToReply={(id) => void handleJumpToReply(id)}
                      onOpenPhoto={handleOpenPhoto}
                    />
                  </div>
                );
              })}
            </div>

            {isLoadingNewer && (
              <div className="mt-2 flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-xs text-muted-foreground shadow">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                  Yangi xabarlar...
                </span>
              </div>
            )}
          </div>
        )}

        {/* Scroll to latest button */}
        {showScrollBottom && !isInitialLoading && (
          <button
            type="button"
            onClick={handleScrollToBottom}
            title={hasNewer ? 'Oxirgi xabarlarga qaytish' : 'Pastga tushish'}
            className="absolute bottom-5 right-5 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-lg transition-colors hover:bg-surface-elevated cursor-pointer"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Lightbox photo viewer */}
      <Lightbox
        open={lightboxIndex >= 0}
        index={lightboxIndex}
        close={() => setLightboxIndex(-1)}
        slides={photoSlides.map((s) => ({ src: s.src, alt: s.title }))}
      />
    </div>
  );
}
