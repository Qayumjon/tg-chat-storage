import fs from 'node:fs';
import type { Readable } from 'node:stream';
import { parserStream } from 'stream-json';
import { pick } from 'stream-json/filters/pick.js';
import { streamArray } from 'stream-json/streamers/stream-array.js';
import {
  guessMimeTypeFromPath,
  isFileNotIncludedMarker,
  sanitizeExportRelPath,
} from '../common/security';

export interface NormalizedTextEntity {
  type: string;
  text: string;
  href?: string;
}

export interface NormalizedInlineButton {
  type: string;
  text: string;
  data?: string;
}

export interface ParsedAttachmentInput {
  position: number;
  mediaType: string;
  exportPath: string | null;
  thumbnailPath: string | null;
  originalFilename: string | null;
  mimeType: string;
  isMissing: boolean;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  expectedSize: bigint | null;
}

export interface NormalizedTelegramMessage {
  telegramMsgId: bigint;
  msgType: string;
  serviceAction: string | null;
  telegramSenderId: string | null;
  senderDisplayName: string | null;
  replyToMsgId: bigint | null;
  forwardedFrom: string | null;
  sentAt: Date;
  editedAt: Date | null;
  plainText: string;
  textEntities: NormalizedTextEntity[];
  inlineButtons: NormalizedInlineButton[][] | null;
  searchTextNorm: string;
  attachments: ParsedAttachmentInput[];
  rawJson: Record<string, unknown>;
}

export interface TelegramChatHeader {
  telegramChatId: bigint;
  type: string;
  title: string;
}

export function normalizeTextEntities(
  textEntitiesField: unknown,
  textField: unknown,
): NormalizedTextEntity[] {
  if (Array.isArray(textEntitiesField)) {
    const out: NormalizedTextEntity[] = [];
    for (const item of textEntitiesField) {
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const text = typeof obj.text === 'string' ? obj.text : '';
        if (!text) continue;
        const entity: NormalizedTextEntity = {
          type: typeof obj.type === 'string' ? obj.type : 'plain',
          text,
        };
        if (typeof obj.href === 'string' && obj.href) {
          entity.href = obj.href;
        }
        out.push(entity);
      }
    }
    return out;
  }

  if (typeof textField === 'string') {
    return textField ? [{ type: 'plain', text: textField }] : [];
  }

  if (Array.isArray(textField)) {
    const out: NormalizedTextEntity[] = [];
    for (const part of textField) {
      if (typeof part === 'string') {
        if (part) out.push({ type: 'plain', text: part });
      } else if (part && typeof part === 'object') {
        const obj = part as Record<string, unknown>;
        const text = typeof obj.text === 'string' ? obj.text : '';
        if (!text) continue;
        const entity: NormalizedTextEntity = {
          type: typeof obj.type === 'string' ? obj.type : 'plain',
          text,
        };
        if (typeof obj.href === 'string' && obj.href) {
          entity.href = obj.href;
        }
        out.push(entity);
      }
    }
    return out;
  }

  return [];
}

export function normalizeInlineButtons(raw: unknown): NormalizedInlineButton[][] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const rows: NormalizedInlineButton[][] = [];
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const cleanRow: NormalizedInlineButton[] = [];
    for (const btn of row) {
      if (!btn || typeof btn !== 'object') continue;
      const obj = btn as Record<string, unknown>;
      const text = typeof obj.text === 'string' ? obj.text : '';
      const type = typeof obj.type === 'string' ? obj.type : 'unknown';
      const entry: NormalizedInlineButton = { type, text };
      if (typeof obj.data === 'string') {
        entry.data = obj.data;
      }
      cleanRow.push(entry);
    }
    if (cleanRow.length > 0) rows.push(cleanRow);
  }
  return rows.length > 0 ? rows : null;
}

export function parseTelegramTimestamp(unixtime: unknown, isoLocal: unknown): Date {
  if (typeof unixtime === 'string' || typeof unixtime === 'number') {
    const sec = Number(unixtime);
    if (Number.isFinite(sec) && sec > 0) {
      return new Date(sec * 1000);
    }
  }
  if (typeof isoLocal === 'string' && isoLocal) {
    const parsed = new Date(isoLocal);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date(0);
}

function toOptionalBigInt(value: unknown): bigint | null {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value));
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return BigInt(value.trim());
  return null;
}

function toOptionalInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

export function normalizeTelegramMessage(raw: Record<string, unknown>): NormalizedTelegramMessage | null {
  const telegramMsgId = toOptionalBigInt(raw.id);
  if (telegramMsgId === null) return null;

  const msgType = typeof raw.type === 'string' ? raw.type : 'message';
  const serviceAction = typeof raw.action === 'string' ? raw.action : null;

  const telegramSenderId =
    typeof raw.from_id === 'string' && raw.from_id.trim()
      ? raw.from_id.trim()
      : typeof raw.actor_id === 'string' && raw.actor_id.trim()
        ? raw.actor_id.trim()
        : null;

  const senderDisplayName =
    typeof raw.from === 'string' && raw.from.trim()
      ? raw.from.trim()
      : typeof raw.actor === 'string' && raw.actor.trim()
        ? raw.actor.trim()
        : null;

  const replyToMsgId = toOptionalBigInt(raw.reply_to_message_id);
  const forwardedFrom = typeof raw.forwarded_from === 'string' ? raw.forwarded_from : null;
  const sentAt = parseTelegramTimestamp(raw.date_unixtime, raw.date);
  const editedAt =
    raw.edited_unixtime !== undefined || raw.edited !== undefined
      ? parseTelegramTimestamp(raw.edited_unixtime, raw.edited)
      : null;

  const textEntities = normalizeTextEntities(raw.text_entities, raw.text);
  const plainText = textEntities.map((e) => e.text).join('');
  const inlineButtons = normalizeInlineButtons(raw.inline_bot_buttons);

  const attachments: ParsedAttachmentInput[] = [];
  let pos = 0;

  // Photo attachment
  if (typeof raw.photo === 'string' && raw.photo.length > 0) {
    const missing = isFileNotIncludedMarker(raw.photo);
    const safePath = missing ? null : sanitizeExportRelPath(raw.photo);
    attachments.push({
      position: pos++,
      mediaType: 'photo',
      exportPath: safePath,
      thumbnailPath: null,
      originalFilename: safePath ? safePath.split('/').pop() ?? null : null,
      mimeType: safePath ? guessMimeTypeFromPath(safePath) : 'image/jpeg',
      isMissing: missing || safePath === null,
      width: toOptionalInt(raw.width),
      height: toOptionalInt(raw.height),
      durationSec: null,
      expectedSize: toOptionalBigInt(raw.photo_file_size),
    });
  }

  // Video / animation / voice / audio / sticker / generic file attachment
  if (typeof raw.file === 'string' && raw.file.length > 0) {
    const missing = isFileNotIncludedMarker(raw.file);
    const safePath = missing ? null : sanitizeExportRelPath(raw.file);
    const rawThumb = typeof raw.thumbnail === 'string' ? raw.thumbnail : null;
    const safeThumb =
      rawThumb && !isFileNotIncludedMarker(rawThumb) ? sanitizeExportRelPath(rawThumb) : null;
    const mediaType = typeof raw.media_type === 'string' ? raw.media_type : 'file';
    const mimeType =
      typeof raw.mime_type === 'string' && raw.mime_type
        ? raw.mime_type
        : safePath
          ? guessMimeTypeFromPath(safePath)
          : 'application/octet-stream';
    const originalFilename =
      typeof raw.file_name === 'string' && raw.file_name
        ? raw.file_name
        : safePath
          ? safePath.split('/').pop() ?? null
          : null;

    attachments.push({
      position: pos++,
      mediaType,
      exportPath: safePath,
      thumbnailPath: safeThumb,
      originalFilename,
      mimeType,
      isMissing: missing || safePath === null,
      width: toOptionalInt(raw.width),
      height: toOptionalInt(raw.height),
      durationSec: toOptionalInt(raw.duration_seconds),
      expectedSize: toOptionalBigInt(raw.file_size),
    });
  }

  return {
    telegramMsgId,
    msgType,
    serviceAction,
    telegramSenderId,
    senderDisplayName,
    replyToMsgId,
    forwardedFrom,
    sentAt,
    editedAt,
    plainText,
    textEntities,
    inlineButtons,
    searchTextNorm: plainText.toLowerCase().trim(),
    attachments,
    rawJson: raw,
  };
}

/**
 * Streaming reader for top-level Telegram export header (name, type, id).
 * Stops as soon as "messages" key begins so we never load the whole JSON into RAM.
 */
export async function readChatHeaderFromStream(stream: Readable): Promise<TelegramChatHeader> {
  return new Promise((resolve, reject) => {
    const header: { name?: string; type?: string; id?: unknown } = {};
    const p = parserStream();
    let depth = 0;
    let currentKey: string | null = null;
    let resolved = false;

    const finish = () => {
      if (resolved) return;
      resolved = true;
      p.destroy();
      stream.destroy();
      const id = toOptionalBigInt(header.id);
      if (id === null) {
        reject(new Error('result.json ichida chat "id" maydoni topilmadi'));
        return;
      }
      resolve({
        telegramChatId: id,
        type: typeof header.type === 'string' && header.type ? header.type : 'unknown',
        title: typeof header.name === 'string' && header.name ? header.name : `Chat ${id.toString()}`,
      });
    };

    p.on('data', (token: { name: string; value?: unknown }) => {
      if (token.name === 'startObject' || token.name === 'startArray') {
        depth++;
        return;
      }
      if (token.name === 'endObject' || token.name === 'endArray') {
        depth--;
        if (depth === 0) finish();
        return;
      }
      if (depth === 1 && token.name === 'keyValue') {
        currentKey = String(token.value);
        if (currentKey === 'messages' && header.id !== undefined) {
          finish();
        }
        return;
      }
      if (depth === 1 && currentKey) {
        if (currentKey === 'name' && token.name === 'stringValue') header.name = String(token.value);
        if (currentKey === 'type' && token.name === 'stringValue') header.type = String(token.value);
        if (currentKey === 'id' && (token.name === 'numberValue' || token.name === 'stringValue')) {
          header.id = token.value;
        }
      }
    });

    p.on('end', () => finish());
    p.on('error', (err: Error) => {
      if (!resolved) {
        resolved = true;
        reject(err);
      }
    });
    stream.on('error', (err: Error) => {
      if (!resolved) {
        resolved = true;
        reject(err);
      }
    });

    stream.pipe(p);
  });
}

export async function readChatHeaderFromFile(filePath: string): Promise<TelegramChatHeader> {
  return readChatHeaderFromStream(fs.createReadStream(filePath));
}

/**
 * Streams batches of normalized Telegram messages using stream-json without loading the whole file.
 */
export async function streamMessageBatches(
  stream: Readable,
  batchSize: number,
  onBatch: (batch: NormalizedTelegramMessage[]) => Promise<void>,
): Promise<{ totalParsed: number }> {
  const pipeline = stream
    .pipe(parserStream())
    .pipe(pick.asStream({ filter: 'messages' }))
    .pipe(streamArray.asStream());
  let batch: NormalizedTelegramMessage[] = [];
  let totalParsed = 0;

  for await (const chunk of pipeline) {
    const raw = (chunk as { value?: unknown }).value;
    if (!raw || typeof raw !== 'object') continue;
    const normalized = normalizeTelegramMessage(raw as Record<string, unknown>);
    if (!normalized) continue;
    batch.push(normalized);
    totalParsed++;
    if (batch.length >= batchSize) {
      await onBatch(batch);
      batch = [];
    }
  }

  if (batch.length > 0) {
    await onBatch(batch);
  }

  return { totalParsed };
}
