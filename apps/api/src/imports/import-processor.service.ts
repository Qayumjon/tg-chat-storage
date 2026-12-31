import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import { Inject, Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import yauzl from 'yauzl';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import { getEnv } from '../common/env';
import { safeExtension, sanitizeExportRelPath } from '../common/security';
import {
  readChatHeaderFromFile,
  streamMessageBatches,
  type NormalizedTelegramMessage,
  type ParsedAttachmentInput,
} from './telegram-export.parser';
import type { ImportJobPayload } from './import-queue.constants';

const MESSAGE_BATCH_SIZE = 500;
const MAX_IMAGE_BUFFER_BYTES = 40 * 1024 * 1024;

interface ZipIndex {
  zipFile: yauzl.ZipFile;
  rootPrefix: string;
  entries: Map<string, yauzl.Entry>;
  resultJsonEntry: yauzl.Entry;
}

@Injectable()
export class ImportProcessorService {
  private readonly logger = new Logger(ImportProcessorService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  async process(payload: ImportJobPayload): Promise<void> {
    const { importJobId, userId, filePath, fileKind } = payload;

    await this.prisma.importJob.update({
      where: { id: importJobId },
      data: { status: 'parsing', startedAt: new Date(), errorLog: null },
    });

    let zipHandle: yauzl.ZipFile | null = null;
    try {
      let openResultJsonStream: () => Promise<Readable>;
      let openMediaStream: (relPath: string) => Promise<Readable | null>;

      if (fileKind === 'zip') {
        const indexed = await this.openAndIndexZip(filePath);
        zipHandle = indexed.zipFile;
        openResultJsonStream = () => this.openZipEntryStream(indexed.zipFile, indexed.resultJsonEntry);
        openMediaStream = async (relPath: string) => {
          const clean = sanitizeExportRelPath(relPath);
          if (!clean) return null;
          const entry = indexed.entries.get(clean);
          if (!entry) return null;
          return this.openZipEntryStream(indexed.zipFile, entry);
        };
      } else {
        openResultJsonStream = async () => fs.createReadStream(filePath);
        openMediaStream = async () => null;
      }

      // 1. Read chat header (name, type, id) via streaming parser
      const header =
        fileKind === 'json'
          ? await readChatHeaderFromFile(filePath)
          : await (async () => {
              const s = await openResultJsonStream();
              const { readChatHeaderFromStream } = await import('./telegram-export.parser');
              return readChatHeaderFromStream(s);
            })();

      const chat = await this.prisma.chat.upsert({
        where: {
          userId_telegramChatId: {
            userId,
            telegramChatId: header.telegramChatId,
          },
        },
        update: {
          title: header.title,
          type: header.type,
        },
        create: {
          userId,
          telegramChatId: header.telegramChatId,
          title: header.title,
          type: header.type,
          source: 'export',
        },
      });

      await this.prisma.importJob.update({
        where: { id: importJobId },
        data: { chatId: chat.id },
      });

      // Job-scoped caches (crucial for real exports where one photo is referenced 14+ times!)
      const senderCache = new Map<string, string>();
      const blobCache = new Map<string, { id: string; width: number | null; height: number | null }>();
      let processedCount = 0;
      let skippedCount = 0;
      const botSenderId =
        chat.type === 'bot_chat' ? `user${chat.telegramChatId.toString()}` : null;

      const jsonStream = await openResultJsonStream();
      const { totalParsed } = await streamMessageBatches(
        jsonStream,
        MESSAGE_BATCH_SIZE,
        async (batch: NormalizedTelegramMessage[]) => {
          // Ensure senders exist for this user
          await this.ensureSenders(userId, batch, botSenderId, senderCache);

          const messageRows: Prisma.MessageCreateManyInput[] = batch.map((m) => ({
            chatId: chat.id,
            telegramMsgId: m.telegramMsgId,
            msgType: m.msgType,
            serviceAction: m.serviceAction,
            senderId: m.telegramSenderId ? senderCache.get(m.telegramSenderId) ?? null : null,
            replyToMsgId: m.replyToMsgId,
            forwardedFrom: m.forwardedFrom,
            sentAt: m.sentAt,
            editedAt: m.editedAt,
            plainText: m.plainText,
            textEntities: m.textEntities as unknown as Prisma.InputJsonValue,
            inlineButtons: m.inlineButtons
              ? (m.inlineButtons as unknown as Prisma.InputJsonValue)
              : undefined,
            searchTextNorm: m.searchTextNorm,
            rawJson: m.rawJson as unknown as Prisma.InputJsonValue,
          }));

          const inserted = await this.prisma.message.createMany({
            data: messageRows,
            skipDuplicates: true,
          });
          processedCount += inserted.count;
          skippedCount += batch.length - inserted.count;

          // Attach media idempotently
          const hasAnyAttachments = batch.some((m) => m.attachments.length > 0);
          if (hasAnyAttachments) {
            const dbMsgs = await this.prisma.message.findMany({
              where: {
                chatId: chat.id,
                telegramMsgId: { in: batch.map((m) => m.telegramMsgId) },
              },
              select: { id: true, telegramMsgId: true },
            });
            const msgIdMap = new Map(dbMsgs.map((m) => [m.telegramMsgId.toString(), m.id]));

            const attachmentRows: Prisma.MessageAttachmentCreateManyInput[] = [];
            const existingAtts = await this.prisma.messageAttachment.findMany({
              where: { messageId: { in: Array.from(msgIdMap.values()) } },
              select: { id: true, messageId: true, position: true, blobId: true, isMissing: true },
            });
            const existingAttMap = new Map(
              existingAtts.map((a) => [`${a.messageId}:${a.position}`, a]),
            );

            for (const m of batch) {
              if (m.attachments.length === 0) continue;
              const messageId = msgIdMap.get(m.telegramMsgId.toString());
              if (!messageId) continue;

              for (const att of m.attachments) {
                const existing = existingAttMap.get(`${messageId}:${att.position}`);
                // Skip already-resolved attachments on re-import
                if (existing && existing.blobId !== null && !existing.isMissing) {
                  continue;
                }

                const resolved = await this.storeAttachment(
                  userId,
                  att,
                  openMediaStream,
                  blobCache,
                );

                if (existing) {
                  // Backfill previously missing media when a full ZIP is uploaded later
                  if (resolved.blobId && !resolved.isMissing) {
                    await this.prisma.messageAttachment.update({
                      where: { id: existing.id },
                      data: {
                        blobId: resolved.blobId,
                        isMissing: false,
                        width: resolved.width,
                        height: resolved.height,
                      },
                    });
                  }
                } else {
                  attachmentRows.push({
                    messageId,
                    blobId: resolved.blobId,
                    position: att.position,
                    mediaType: att.mediaType,
                    originalFilename: att.originalFilename,
                    exportPath: att.exportPath,
                    isMissing: resolved.isMissing,
                    width: resolved.width,
                    height: resolved.height,
                    durationSec: att.durationSec,
                    expectedSize: att.expectedSize,
                  });
                }
              }
            }

            if (attachmentRows.length > 0) {
              await this.prisma.messageAttachment.createMany({
                data: attachmentRows,
                skipDuplicates: true,
              });
            }
          }

          await this.prisma.importJob.update({
            where: { id: importJobId },
            data: { processedCount, skippedCount },
          });
        },
      );

      // Recalculate chat summary stats
      const stats = await this.prisma.message.aggregate({
        where: { chatId: chat.id },
        _count: { id: true },
        _max: { sentAt: true },
      });

      await this.prisma.chat.update({
        where: { id: chat.id },
        data: {
          messageCount: stats._count.id,
          lastMessageAt: stats._max.sentAt,
        },
      });

      await this.prisma.importJob.update({
        where: { id: importJobId },
        data: {
          status: 'done',
          totalCount: totalParsed,
          processedCount,
          skippedCount,
          finishedAt: new Date(),
        },
      });

      this.logger.log(
        `Import job ${importJobId} completed: parsed=${totalParsed}, inserted=${processedCount}, skipped=${skippedCount}`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Import job ${importJobId} failed: ${message}`);
      await this.prisma.importJob.update({
        where: { id: importJobId },
        data: {
          status: 'failed',
          errorLog: message.slice(0, 4000),
          finishedAt: new Date(),
        },
      });
      throw err;
    } finally {
      if (zipHandle) {
        try {
          zipHandle.close();
        } catch {
          // ignore close errors
        }
      }
      await fsp.rm(filePath, { force: true }).catch(() => undefined);
    }
  }

  private async ensureSenders(
    userId: string,
    batch: NormalizedTelegramMessage[],
    botSenderId: string | null,
    cache: Map<string, string>,
  ): Promise<void> {
    const missing = new Map<string, string>();
    for (const m of batch) {
      if (!m.telegramSenderId || cache.has(m.telegramSenderId)) continue;
      missing.set(m.telegramSenderId, m.senderDisplayName ?? m.telegramSenderId);
    }
    if (missing.size === 0) return;

    const existing = await this.prisma.sender.findMany({
      where: {
        userId,
        telegramSenderId: { in: Array.from(missing.keys()) },
      },
      select: { id: true, telegramSenderId: true },
    });
    for (const row of existing) {
      cache.set(row.telegramSenderId, row.id);
      missing.delete(row.telegramSenderId);
    }

    if (missing.size > 0) {
      await this.prisma.sender.createMany({
        data: Array.from(missing.entries()).map(([telegramSenderId, displayName]) => ({
          userId,
          telegramSenderId,
          displayName,
          isBot: botSenderId !== null && telegramSenderId === botSenderId,
        })),
        skipDuplicates: true,
      });
      const created = await this.prisma.sender.findMany({
        where: {
          userId,
          telegramSenderId: { in: Array.from(missing.keys()) },
        },
        select: { id: true, telegramSenderId: true },
      });
      for (const row of created) {
        cache.set(row.telegramSenderId, row.id);
      }
    }
  }

  private async storeAttachment(
    userId: string,
    att: ParsedAttachmentInput,
    openMediaStream: (relPath: string) => Promise<Readable | null>,
    blobCache: Map<string, { id: string; width: number | null; height: number | null }>,
  ): Promise<{
    blobId: string | null;
    isMissing: boolean;
    width: number | null;
    height: number | null;
  }> {
    if (att.isMissing || !att.exportPath) {
      return {
        blobId: null,
        isMissing: true,
        width: att.width,
        height: att.height,
      };
    }

    const cached = blobCache.get(att.exportPath);
    if (cached) {
      return {
        blobId: cached.id,
        isMissing: false,
        width: att.width ?? cached.width,
        height: att.height ?? cached.height,
      };
    }

    const stream = await openMediaStream(att.exportPath);
    if (!stream) {
      return {
        blobId: null,
        isMissing: true,
        width: att.width,
        height: att.height,
      };
    }

    const ext = safeExtension(att.mimeType, att.exportPath);
    const storageKey = `${userId}/media/${crypto.randomUUID()}${ext}`;
    let thumbnailKey: string | null = null;
    let width = att.width;
    let height = att.height;
    let sizeBytes = 0;

    if (att.mediaType === 'photo' && Number(att.expectedSize ?? 0n) <= MAX_IMAGE_BUFFER_BYTES) {
      const buffer = await this.streamToBuffer(stream, MAX_IMAGE_BUFFER_BYTES);
      const saved = await this.storage.put(storageKey, buffer);
      sizeBytes = saved.sizeBytes;

      try {
        const meta = await sharp(buffer).metadata();
        width = width ?? meta.width ?? null;
        height = height ?? meta.height ?? null;

        const thumbBuf = await sharp(buffer)
          .rotate()
          .resize({ width: 640, withoutEnlargement: true })
          .webp({ quality: 78 })
          .toBuffer();
        const candidateThumbKey = `${userId}/thumbs/${crypto.randomUUID()}.webp`;
        await this.storage.put(candidateThumbKey, thumbBuf);
        thumbnailKey = candidateThumbKey;
      } catch (err) {
        this.logger.warn(`Thumbnail generation skipped for ${att.exportPath}: ${(err as Error).message}`);
      }
    } else {
      // Stream videos, animations, audio, and generic files directly to disk without RAM buffering
      const saved = await this.storage.put(storageKey, stream);
      sizeBytes = saved.sizeBytes;

      // Save bundled Telegram video/animation thumbnail so V1 previews are ready
      if (att.thumbnailPath) {
        const thumbStream = await openMediaStream(att.thumbnailPath);
        if (thumbStream) {
          try {
            const thumbBuf = await this.streamToBuffer(thumbStream, 5 * 1024 * 1024);
            const webpThumb = await sharp(thumbBuf)
              .resize({ width: 640, withoutEnlargement: true })
              .webp({ quality: 76 })
              .toBuffer();
            const candidateThumbKey = `${userId}/thumbs/${crypto.randomUUID()}.webp`;
            await this.storage.put(candidateThumbKey, webpThumb);
            thumbnailKey = candidateThumbKey;
          } catch (err) {
            this.logger.warn(`Video thumbnail skipped for ${att.thumbnailPath}: ${(err as Error).message}`);
          }
        }
      }
    }

    const blob = await this.prisma.mediaBlob.create({
      data: {
        userId,
        storageKey,
        thumbnailKey,
        mimeType: att.mimeType,
        sizeBytes: BigInt(sizeBytes),
        width,
        height,
        durationSec: att.durationSec,
      },
      select: { id: true, width: true, height: true },
    });

    blobCache.set(att.exportPath, blob);
    return {
      blobId: blob.id,
      isMissing: false,
      width: blob.width,
      height: blob.height,
    };
  }

  private async streamToBuffer(stream: Readable, maxBytes: number): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        stream.destroy();
        throw new Error(`Fayl ruxsat etilgan hajmdan oshib ketdi (${maxBytes} bytes)`);
      }
      chunks.push(buf);
    }
    return Buffer.concat(chunks, total);
  }

  private async openAndIndexZip(zipPath: string): Promise<ZipIndex> {
    const maxUncompressed = getEnv().MAX_ZIP_UNCOMPRESSED_BYTES;
    const zipFile = await new Promise<yauzl.ZipFile>((resolve, reject) => {
      yauzl.open(zipPath, { lazyEntries: true, autoClose: false, decodeStrings: true }, (err, zf) => {
        if (err || !zf) reject(err ?? new Error('ZIP faylini ochib bo‘lmadi'));
        else resolve(zf);
      });
    });

    const rawEntries = new Map<string, yauzl.Entry>();
    let totalUncompressed = 0;

    await new Promise<void>((resolve, reject) => {
      zipFile.on('entry', (entry: yauzl.Entry) => {
        if (/\/$/.test(entry.fileName)) {
          zipFile.readEntry();
          return;
        }
        const safe = sanitizeExportRelPath(entry.fileName);
        if (!safe) {
          reject(new Error(`Xavfsiz bo‘lmagan ZIP yo‘li aniqlandi: ${entry.fileName}`));
          return;
        }
        totalUncompressed += entry.uncompressedSize;
        if (totalUncompressed > maxUncompressed) {
          reject(new Error('ZIP arxiv ochilganda maksimal hajmdan oshib ketdi (ZIP bomb himoyasi)'));
          return;
        }
        rawEntries.set(safe, entry);
        zipFile.readEntry();
      });
      zipFile.on('end', () => resolve());
      zipFile.on('error', (err) => reject(err));
      zipFile.readEntry();
    });

    // Support both root result.json and single top-level wrapper folder (e.g. ChatExport_.../result.json)
    let resultKey: string | null = null;
    if (rawEntries.has('result.json')) {
      resultKey = 'result.json';
    } else {
      for (const key of rawEntries.keys()) {
        if (key.endsWith('/result.json') && key.split('/').length === 2) {
          resultKey = key;
          break;
        }
      }
    }
    if (!resultKey) {
      zipFile.close();
      throw new Error('ZIP arxiv ichida result.json topilmadi');
    }

    const rootPrefix = resultKey === 'result.json' ? '' : resultKey.slice(0, -'result.json'.length);
    const normalizedEntries = new Map<string, yauzl.Entry>();
    for (const [k, v] of rawEntries.entries()) {
      if (rootPrefix && k.startsWith(rootPrefix)) {
        normalizedEntries.set(k.slice(rootPrefix.length), v);
      } else if (!rootPrefix) {
        normalizedEntries.set(k, v);
      }
    }

    return {
      zipFile,
      rootPrefix,
      entries: normalizedEntries,
      resultJsonEntry: rawEntries.get(resultKey)!,
    };
  }

  private openZipEntryStream(zipFile: yauzl.ZipFile, entry: yauzl.Entry): Promise<Readable> {
    return new Promise((resolve, reject) => {
      zipFile.openReadStream(entry, (err, stream) => {
        if (err || !stream) reject(err ?? new Error(`ZIP elementini o‘qib bo‘lmadi: ${entry.fileName}`));
        else resolve(stream);
      });
    });
  }
}
