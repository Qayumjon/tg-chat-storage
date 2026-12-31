import { useState } from 'react';
import { getSafeHref } from '@/lib/safe-url';
import type { TextEntity } from '@/lib/types';

function SpoilerSpan({ text }: { text: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      onClick={() => setRevealed((v) => !v)}
      title={revealed ? undefined : 'Ko‘rish uchun bosing'}
      className={
        revealed
          ? 'rounded px-0.5 transition-colors bg-accent-soft/60 cursor-pointer'
          : 'rounded px-0.5 bg-muted-foreground/45 text-transparent blur-[3px] select-none cursor-pointer transition-all'
      }
    >
      {text}
    </span>
  );
}

/**
 * Pure React node renderer for Telegram text_entities.
 * Never uses dangerouslySetInnerHTML; external URLs pass strict protocol allowlist.
 */
export function EntityText({
  entities,
  fallbackText,
}: {
  entities: TextEntity[] | null;
  fallbackText: string;
}) {
  if (!entities || entities.length === 0) {
    return fallbackText ? <>{fallbackText}</> : null;
  }

  return (
    <>
      {entities.map((entity, idx) => {
        const key = `${idx}-${entity.type}`;
        const text = entity.text ?? '';
        switch (entity.type) {
          case 'bold':
            return (
              <strong key={key} className="font-semibold">
                {text}
              </strong>
            );
          case 'italic':
            return (
              <em key={key} className="italic">
                {text}
              </em>
            );
          case 'underline':
            return (
              <span key={key} className="underline underline-offset-2">
                {text}
              </span>
            );
          case 'strikethrough':
            return (
              <span key={key} className="line-through opacity-80">
                {text}
              </span>
            );
          case 'code':
            return (
              <code
                key={key}
                className="rounded bg-black/8 px-1 py-0.5 font-mono text-[0.88em] text-accent dark:bg-black/30"
              >
                {text}
              </code>
            );
          case 'pre':
            return (
              <pre
                key={key}
                className="my-1.5 overflow-x-auto rounded-lg bg-black/6 p-2.5 font-mono text-[12.5px] leading-relaxed dark:bg-black/35"
              >
                <code>{text}</code>
              </pre>
            );
          case 'spoiler':
            return <SpoilerSpan key={key} text={text} />;
          case 'text_link': {
            const href = getSafeHref(entity.href);
            if (!href) return <span key={key}>{text}</span>;
            return (
              <a
                key={key}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline break-words"
              >
                {text}
              </a>
            );
          }
          case 'link': {
            const href = getSafeHref(text);
            if (!href) return <span key={key}>{text}</span>;
            return (
              <a
                key={key}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline break-all"
              >
                {text}
              </a>
            );
          }
          case 'bot_command':
          case 'mention':
          case 'hashtag':
          case 'cashtag':
            return (
              <span key={key} className="text-accent">
                {text}
              </span>
            );
          default:
            return <span key={key}>{text}</span>;
        }
      })}
    </>
  );
}
