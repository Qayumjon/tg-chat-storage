import { ExternalLink, Film, FileWarning, Forward, Pin } from 'lucide-react';
import { getSafeHref } from '@/lib/safe-url';
import type { AttachmentDto, MessageDto } from '@/lib/types';
import { avatarColorClass, cn, formatBytes, formatDuration, formatTime, getInitials } from '@/lib/utils';
import { EntityText } from './EntityText';

function fitBox(width: number | null, height: number | null, maxW = 340, maxH = 400) {
  const rw = width && width > 0 ? width : 320;
  const rh = height && height > 0 ? height : 220;
  const scale = Math.min(maxW / rw, maxH / rh, 1);
  return {
    width: Math.max(120, Math.round(rw * scale)),
    height: Math.max(90, Math.round(rh * scale)),
  };
}

function AttachmentView({
  att,
  onOpenPhoto,
}: {
  att: AttachmentDto;
  onOpenPhoto: (blobId: string) => void;
}) {
  if (att.isMissing || !att.blobId) {
    return (
      <div className="mb-2 flex items-center gap-2 rounded-lg border border-dashed border-border bg-black/10 px-3 py-2 text-xs text-muted-foreground">
        <FileWarning className="h-4 w-4 shrink-0" />
        <div className="min-w-0">
          <div className="truncate font-medium">
            {att.originalFilename ?? att.mediaType}
          </div>
          <div className="text-[11px] opacity-80">
            Fayl eksportga kirmagan {att.expectedSize ? `(${formatBytes(att.expectedSize)})` : ''}
          </div>
        </div>
      </div>
    );
  }

  if (att.mediaType === 'photo') {
    const box = fitBox(att.width, att.height);
    return (
      <button
        type="button"
        onClick={() => onOpenPhoto(att.blobId!)}
        className="group relative mb-2 block max-w-full overflow-hidden rounded-lg bg-black/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{ width: box.width, maxWidth: '100%', aspectRatio: `${box.width} / ${box.height}` }}
      >
        <img
          src={`/api/media/${att.blobId}/thumb`}
          alt={att.originalFilename ?? 'Rasm'}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.015]"
        />
      </button>
    );
  }

  // Videos / animations / other media stored safely; full player arrives in V1
  const box = fitBox(att.width, att.height, 320, 260);
  const label = att.mediaType === 'animation' ? 'GIF / Animatsiya' : att.mediaType === 'video_file' ? 'Video' : att.mediaType;

  return (
    <div className="mb-2 overflow-hidden rounded-lg border border-border/70 bg-black/20">
      {att.hasThumbnail ? (
        <div
          className="relative max-w-full overflow-hidden"
          style={{ width: box.width, maxWidth: '100%', aspectRatio: `${box.width} / ${box.height}` }}
        >
          <img
            src={`/api/media/${att.blobId}/thumb`}
            alt={att.originalFilename ?? label}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white">
            <Film className="h-7 w-7 opacity-90" />
            <span className="mt-1 rounded bg-black/60 px-2 py-0.5 text-[11px] font-medium">
              {label}
              {att.durationSec ? ` · ${formatDuration(att.durationSec)}` : ''}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-muted-foreground">
          <Film className="h-4 w-4 shrink-0 text-accent" />
          <span className="truncate font-medium text-foreground">
            {att.originalFilename ?? label}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 bg-black/15 px-2.5 py-1.5 text-[11px] text-muted-foreground">
        <span className="truncate">{att.originalFilename ?? label}</span>
        <a
          href={`/api/media/${att.blobId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 font-medium text-accent hover:underline"
        >
          Ochish
        </a>
      </div>
    </div>
  );
}

export function MessageBubble({
  message,
  showSender,
  highlighted,
  onJumpToReply,
  onOpenPhoto,
}: {
  message: MessageDto;
  showSender: boolean;
  highlighted: boolean;
  onJumpToReply: (telegramMsgId: string) => void;
  onOpenPhoto: (blobId: string) => void;
}) {
  if (message.msgType === 'service') {
    return (
      <div className={cn('flex justify-center px-4 py-1.5', highlighted && 'animate-msg-highlight')}>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-surface/80 px-3 py-1 text-xs text-muted-foreground backdrop-blur-sm">
          <Pin className="h-3 w-3" />
          <span>
            {message.sender?.displayName ? `${message.sender.displayName}: ` : ''}
            {message.serviceAction ?? 'Xizmat xabari'}
          </span>
        </div>
      </div>
    );
  }

  const senderName = message.sender?.displayName ?? 'Noma’lum';
  const senderSeed = message.sender?.telegramSenderId ?? senderName;
  const isBot = message.sender?.isBot ?? false;

  return (
    <div
      className={cn(
        'flex gap-2.5 px-4 py-0.5 transition-colors',
        highlighted && 'animate-msg-highlight rounded-md',
      )}
    >
      {/* Avatar column */}
      <div className="w-9 shrink-0 pt-0.5">
        {showSender && (
          <div
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white shadow-sm',
              avatarColorClass(senderSeed),
            )}
          >
            {getInitials(senderName)}
          </div>
        )}
      </div>

      {/* Bubble + inline buttons */}
      <div className="min-w-0 max-w-[min(640px,82%)]">
        <div
          className={cn(
            'rounded-2xl rounded-tl-md border border-border/60 px-3.5 py-2 shadow-sm',
            isBot ? 'bg-bubble-bot' : 'bg-bubble-in',
          )}
        >
          {showSender && (
            <div className="mb-1 flex items-center gap-1.5">
              <span className="truncate text-[13px] font-semibold text-accent">
                {senderName}
              </span>
              {isBot && (
                <span className="rounded bg-accent-soft px-1 py-px text-[10px] font-semibold uppercase tracking-wide text-accent">
                  bot
                </span>
              )}
            </div>
          )}

          {message.forwardedFrom && (
            <div className="mb-1.5 flex items-center gap-1 text-[11px] text-accent">
              <Forward className="h-3 w-3 shrink-0" />
              <span className="truncate">Uzatilgan: {message.forwardedFrom}</span>
            </div>
          )}

          {message.replyToMsgId && (
            <button
              type="button"
              onClick={() => onJumpToReply(message.replyToMsgId!)}
              className="mb-2 block w-full rounded-md border-l-2 border-accent bg-accent-soft/60 px-2.5 py-1 text-left transition-colors hover:bg-accent-soft cursor-pointer"
            >
              <div className="truncate text-[11px] font-semibold text-accent">
                {message.replyPreview?.senderName ?? `Xabar #${message.replyToMsgId}`}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {message.replyPreview
                  ? message.replyPreview.plainText || (message.replyPreview.hasMedia ? 'Media' : '—')
                  : 'Xabar topilmadi yoki o‘chirilgan'}
              </div>
            </button>
          )}

          {message.attachments.map((att) => (
            <AttachmentView key={att.id} att={att} onOpenPhoto={onOpenPhoto} />
          ))}

          {(message.plainText || (message.textEntities && message.textEntities.length > 0)) && (
            <div className="whitespace-pre-wrap break-words text-[14px] leading-[1.45] text-foreground">
              <EntityText entities={message.textEntities} fallbackText={message.plainText} />
            </div>
          )}

          <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground select-none">
            {message.editedAt && <span>tahrirlangan</span>}
            <span>{formatTime(message.sentAt)}</span>
          </div>
        </div>

        {/* Inline bot buttons (URL strictly validated from `data` field) */}
        {message.inlineButtons && message.inlineButtons.length > 0 && (
          <div className="mt-1 space-y-1">
            {message.inlineButtons.map((row, rowIdx) => (
              <div key={rowIdx} className="flex flex-wrap gap-1">
                {row.map((btn, btnIdx) => {
                  const safeHref = btn.type === 'url' ? getSafeHref(btn.data) : null;
                  if (safeHref) {
                    return (
                      <a
                        key={btnIdx}
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 min-w-[120px] items-center justify-center gap-1.5 rounded-lg border border-border/70 bg-surface/90 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-surface-elevated"
                      >
                        <span className="truncate">{btn.text}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                      </a>
                    );
                  }
                  return (
                    <span
                      key={btnIdx}
                      className="inline-flex flex-1 min-w-[120px] items-center justify-center rounded-lg border border-border/60 bg-surface/70 px-3 py-1.5 text-xs text-muted-foreground"
                    >
                      {btn.text}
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
