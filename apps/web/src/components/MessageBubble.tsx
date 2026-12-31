import { ArrowUpRight, FileWarning, Film, Forward, Play } from 'lucide-react';
import { getSafeHref } from '@/lib/safe-url';
import type { AttachmentDto, MessageDto } from '@/lib/types';
import {
  avatarGradientClass,
  cn,
  formatBytes,
  formatDuration,
  formatServiceActionLabel,
  formatTime,
  getInitials,
  senderAccentHex,
  senderNameColorClass,
} from '@/lib/utils';
import { EntityText } from './EntityText';

export function fitMediaBox(width: number | null, height: number | null, maxW = 360, maxH = 420) {
  const rw = width && width > 0 ? width : 320;
  const rh = height && height > 0 ? height : 220;
  const scale = Math.min(maxW / rw, maxH / rh, 1);
  return {
    width: Math.max(150, Math.round(rw * scale)),
    height: Math.max(100, Math.round(rh * scale)),
  };
}

function BubbleTail({ isBot }: { isBot: boolean }) {
  return (
    <svg
      width="9"
      height="16"
      viewBox="0 0 9 16"
      className="pointer-events-none absolute bottom-0 -left-[8px]"
      style={{ fill: isBot ? 'var(--bubble-bot)' : 'var(--bubble-in)' }}
      aria-hidden="true"
    >
      <path d="M9 16H0.8C0.2 16 -0.1 15.3 0.3 14.9C3.6 11.4 6 6.8 6 0H9V16Z" />
    </svg>
  );
}

function AttachmentView({
  att,
  onOpenPhoto,
  overlayTime,
  isEdgeTop,
  isEdgeBottom,
}: {
  att: AttachmentDto;
  onOpenPhoto: (blobId: string) => void;
  overlayTime: string | null;
  isEdgeTop: boolean;
  isEdgeBottom: boolean;
}) {
  if (att.isMissing || !att.blobId) {
    return (
      <div className="mx-2.5 my-1.5 flex items-center gap-2.5 rounded-xl border border-dashed border-border bg-black/5 px-3 py-2 text-xs text-muted-foreground dark:bg-black/20">
        <FileWarning className="h-4 w-4 shrink-0 opacity-80" />
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground/85">
            {att.originalFilename ?? att.mediaType}
          </div>
          <div className="text-[11px] opacity-80">
            Fayl eksportga kirmagan {att.expectedSize ? `· ${formatBytes(att.expectedSize)}` : ''}
          </div>
        </div>
      </div>
    );
  }

  if (att.mediaType === 'photo') {
    const box = fitMediaBox(att.width, att.height);
    return (
      <button
        type="button"
        onClick={() => onOpenPhoto(att.blobId!)}
        className={cn(
          'group relative block max-w-full overflow-hidden bg-black/15 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          isEdgeTop ? 'rounded-t-[13px]' : 'rounded-t-[8px]',
          isEdgeBottom ? 'rounded-b-[13px]' : 'rounded-b-[4px]',
        )}
        style={{ width: box.width, maxWidth: '100%', aspectRatio: `${box.width} / ${box.height}` }}
      >
        <img
          src={`/api/media/${att.blobId}/thumb`}
          alt={att.originalFilename ?? 'Rasm'}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.015]"
        />
        {overlayTime && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/50 px-1.5 py-[1px] text-[11px] font-medium text-white backdrop-blur-[2px] tabular-nums">
            {overlayTime}
          </span>
        )}
      </button>
    );
  }

  // Video / GIF / Animation preview with authentic Telegram frosted play button
  const box = fitMediaBox(att.width, att.height, 340, 320);
  const badgeLabel =
    att.mediaType === 'animation'
      ? `GIF${att.durationSec ? ` · ${formatDuration(att.durationSec)}` : ''}`
      : att.durationSec
        ? formatDuration(att.durationSec)
        : 'Video';

  return (
    <a
      href={`/api/media/${att.blobId}`}
      target="_blank"
      rel="noopener noreferrer"
      title={att.originalFilename ?? 'Ochish'}
      className={cn(
        'group relative block max-w-full overflow-hidden bg-black/25',
        isEdgeTop ? 'rounded-t-[13px]' : 'rounded-t-[8px]',
        isEdgeBottom ? 'rounded-b-[13px]' : 'rounded-b-[4px]',
      )}
      style={{
        width: att.hasThumbnail ? box.width : Math.min(box.width, 300),
        maxWidth: '100%',
        aspectRatio: att.hasThumbnail ? `${box.width} / ${box.height}` : undefined,
      }}
    >
      {att.hasThumbnail ? (
        <>
          <img
            src={`/api/media/${att.blobId}/thumb`}
            alt={att.originalFilename ?? badgeLabel}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover brightness-90 transition-transform duration-200 group-hover:scale-[1.015]"
          />
          <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-[2px] tabular-nums">
            {badgeLabel}
          </span>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-transform duration-150 group-hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-white" />
            </div>
          </div>
          {overlayTime && (
            <span className="absolute bottom-2 right-2 rounded-full bg-black/50 px-1.5 py-[1px] text-[11px] font-medium text-white backdrop-blur-[2px] tabular-nums">
              {overlayTime}
            </span>
          )}
        </>
      ) : (
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-foreground">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <Film className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{att.originalFilename ?? badgeLabel}</div>
            <div className="text-[11px] text-muted-foreground">{badgeLabel} · Ochish</div>
          </div>
        </div>
      )}
    </a>
  );
}

export function MessageBubble({
  message,
  isFirstInGroup,
  isLastInGroup,
  isDark,
  highlighted,
  onJumpToReply,
  onOpenPhoto,
}: {
  message: MessageDto;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  isDark: boolean;
  highlighted: boolean;
  onJumpToReply: (telegramMsgId: string) => void;
  onOpenPhoto: (blobId: string) => void;
}) {
  if (message.msgType === 'service') {
    return (
      <div className={cn('flex justify-center px-4 py-1.5', highlighted && 'animate-msg-highlight')}>
        <span className="tg-pill inline-flex max-w-[85%] items-center rounded-full px-3 py-0.5 text-center text-[12.5px] font-medium leading-snug">
          {message.sender?.displayName ? `${message.sender.displayName} ` : ''}
          {formatServiceActionLabel(message.serviceAction)}
        </span>
      </div>
    );
  }

  const senderName = message.sender?.displayName ?? 'Noma’lum';
  const senderSeed = message.sender?.telegramSenderId ?? senderName;
  const isBot = message.sender?.isBot ?? false;
  const hasText = Boolean(
    message.plainText || (message.textEntities && message.textEntities.length > 0),
  );
  const hasAttachments = message.attachments.length > 0;
  const visualMediaOnly =
    hasAttachments &&
    !hasText &&
    !message.replyToMsgId &&
    !message.forwardedFrom &&
    message.attachments.every(
      (a) =>
        !a.isMissing &&
        a.blobId &&
        (a.mediaType === 'photo' ||
          ((a.mediaType === 'video_file' || a.mediaType === 'animation') && a.hasThumbnail)),
    );
  const timeText = message.editedAt
    ? `tahrirlangan ${formatTime(message.sentAt)}`
    : formatTime(message.sentAt);
  const hasHeaderMeta = isFirstInGroup || Boolean(message.forwardedFrom) || Boolean(message.replyToMsgId);
  const senderBorderHex = senderAccentHex(senderSeed);

  return (
    <div
      className={cn(
        'flex items-end gap-2 px-3 sm:px-5',
        isFirstInGroup ? 'pt-1.5' : 'pt-[1.5px]',
        isLastInGroup ? 'pb-1' : 'pb-[1.5px]',
        highlighted && 'animate-msg-highlight rounded-md',
      )}
    >
      {/* Avatar anchored at bottom-left of group (authentic Telegram Desktop) */}
      <div className="w-[38px] shrink-0">
        {isLastInGroup && (
          <div
            className={cn(
              'flex h-[38px] w-[38px] items-center justify-center rounded-full bg-gradient-to-br text-[13px] font-semibold text-white shadow-sm select-none',
              avatarGradientClass(senderSeed),
            )}
          >
            {getInitials(senderName)}
          </div>
        )}
      </div>

      {/* Bubble + inline bot buttons */}
      <div className="min-w-0 max-w-[min(480px,80%)] sm:max-w-[min(540px,76%)]">
        <div
          className={cn(
            'tg-bubble-shadow relative rounded-[14px]',
            isBot ? 'bg-bubble-bot' : 'bg-bubble-in',
            !isFirstInGroup && 'rounded-tl-[7px]',
            !isLastInGroup && 'rounded-bl-[7px]',
            isLastInGroup && 'rounded-bl-[4px]',
            visualMediaOnly ? 'p-[3px]' : 'overflow-visible',
          )}
        >
          {isLastInGroup && <BubbleTail isBot={isBot} />}

          {/* Optional header metadata (sender name / forwarded / reply) */}
          {hasHeaderMeta && (
            <div className={cn('px-3 pt-1.5', !hasAttachments && !hasText ? 'pb-1' : 'pb-1')}>
              {isFirstInGroup && (
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'truncate text-[13px] font-semibold leading-tight',
                      senderNameColorClass(senderSeed, isDark),
                    )}
                  >
                    {senderName}
                  </span>
                  {isBot && (
                    <span className="rounded bg-accent-soft px-1 py-px text-[9.5px] font-semibold uppercase tracking-wide text-accent">
                      bot
                    </span>
                  )}
                </div>
              )}

              {message.forwardedFrom && (
                <div className="mt-0.5 flex items-center gap-1 text-[12px] font-medium text-accent">
                  <Forward className="h-3 w-3 shrink-0" />
                  <span className="truncate">Uzatilgan: {message.forwardedFrom}</span>
                </div>
              )}

              {message.replyToMsgId && (
                <button
                  type="button"
                  onClick={() => onJumpToReply(message.replyToMsgId!)}
                  className="mt-1.5 mb-0.5 block w-full rounded-[6px] border-l-[3px] px-2.5 py-1 text-left transition-colors hover:bg-accent-soft cursor-pointer"
                  style={{
                    borderLeftColor: senderBorderHex,
                    backgroundColor: `color-mix(in srgb, ${senderBorderHex} 12%, transparent)`,
                  }}
                >
                  <div
                    className="truncate text-[12px] font-semibold leading-tight"
                    style={{ color: senderBorderHex }}
                  >
                    {message.replyPreview?.senderName ?? `Xabar #${message.replyToMsgId}`}
                  </div>
                  <div className="truncate text-[12px] text-muted-foreground leading-snug">
                    {message.replyPreview
                      ? message.replyPreview.plainText || (message.replyPreview.hasMedia ? 'Media' : '—')
                      : 'Xabar topilmadi yoki o‘chirilgan'}
                  </div>
                </button>
              )}
            </div>
          )}

          {/* Attachments */}
          {hasAttachments && (
            <div className={cn(visualMediaOnly ? '' : 'px-[3px]', !hasHeaderMeta && !visualMediaOnly && 'pt-[3px]')}>
              {message.attachments.map((att, idx) => (
                <AttachmentView
                  key={att.id}
                  att={att}
                  onOpenPhoto={onOpenPhoto}
                  overlayTime={visualMediaOnly && idx === message.attachments.length - 1 ? timeText : null}
                  isEdgeTop={!hasHeaderMeta && idx === 0}
                  isEdgeBottom={!hasText && idx === message.attachments.length - 1}
                />
              ))}
            </div>
          )}

          {/* Text with Telegram-style inline bottom-right timestamp */}
          {hasText && (
            <div
              className={cn(
                'px-3 pb-1.5 text-[14.5px] leading-[1.42] text-foreground whitespace-pre-wrap break-words',
                !hasHeaderMeta && !hasAttachments && 'pt-1.5',
                hasAttachments && 'pt-1.5',
              )}
            >
              <EntityText entities={message.textEntities} fallbackText={message.plainText} />
              <span
                className={cn(
                  'float-right ml-2.5 mt-[5px] text-[11px] leading-none text-muted-foreground/90 select-none tabular-nums',
                )}
              >
                {timeText}
              </span>
              <span className="clear-both block h-0" />
            </div>
          )}

          {/* Timestamp fallback when neither text nor pure visual media */}
          {!hasText && !visualMediaOnly && (
            <div className="flex justify-end px-3 pb-1.5 pt-0.5 text-[11px] text-muted-foreground/90 select-none tabular-nums">
              {timeText}
            </div>
          )}
        </div>

        {/* Telegram inline_bot_buttons glass grid */}
        {message.inlineButtons && message.inlineButtons.length > 0 && (
          <div className="mt-[4px] space-y-[3px]">
            {message.inlineButtons.map((row, rowIdx) => (
              <div key={rowIdx} className="flex gap-[3px]">
                {row.map((btn, btnIdx) => {
                  const safeHref = btn.type === 'url' ? getSafeHref(btn.data) : null;
                  if (safeHref) {
                    return (
                      <a
                        key={btnIdx}
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative inline-flex h-[34px] flex-1 min-w-[110px] items-center justify-center rounded-[8px] px-5 text-[13px] font-medium backdrop-blur-md transition-colors"
                        style={{
                          backgroundColor: 'var(--inline-btn)',
                          color: 'var(--inline-btn-fg)',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = 'var(--inline-btn-hover)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'var(--inline-btn)';
                        }}
                      >
                        <span className="truncate">{btn.text}</span>
                        <ArrowUpRight className="absolute right-1.5 top-1.5 h-3 w-3 opacity-80" />
                      </a>
                    );
                  }
                  return (
                    <span
                      key={btnIdx}
                      className="inline-flex h-[34px] flex-1 min-w-[110px] items-center justify-center rounded-[8px] px-3 text-[13px] font-medium opacity-80 backdrop-blur-md"
                      style={{
                        backgroundColor: 'var(--inline-btn)',
                        color: 'var(--inline-btn-fg)',
                      }}
                    >
                      <span className="truncate">{btn.text}</span>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
