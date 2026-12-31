import { Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import {
  bigIntToString,
  type ChatDto,
  type MessageDto,
  type ReplyPreviewDto,
} from '../common/serialize';
import type { Prisma } from '@prisma/client';

export interface MessageCursor {
  sentAt: string;
  telegramMsgId: string;
}

export interface MessagesPageDto {
  items: MessageDto[];
  hasOlder: boolean;
  hasNewer: boolean;
  oldestCursor: MessageCursor | null;
  newestCursor: MessageCursor | null;
  anchorTelegramMsgId: string | null;
}

export interface ChatMediaItemDto {
  attachmentId: string;
  telegramMsgId: string;
  sentAt: string;
  blobId: string;
  mediaType: string;
  originalFilename: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  mimeType: string | null;
  hasThumbnail: boolean;
}

export interface GetMessagesParams {
  limit?: number;
  beforeSentAt?: string;
  beforeMsgId?: string;
  afterSentAt?: string;
  afterMsgId?: string;
  aroundMsgId?: string;
  aroundDate?: string;
}

const messageInclude = {
  sender: true,
  attachments: {
    orderBy: { position: 'asc' as const },
    include: {
      blob: {
        select: {
          id: true,
          mimeType: true,
          thumbnailKey: true,
        },
      },
    },
  },
} satisfies Prisma.MessageInclude;

type MessageWithRelations = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

@Injectable()
export class ChatsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  private toChatDto(chat: {
    id: string;
    telegramChatId: bigint;
    type: string;
    title: string;
    source: string;
    lastMessageAt: Date | null;
    messageCount: number;
    createdAt: Date;
    updatedAt: Date;
  }): ChatDto {
    return {
      id: chat.id,
      telegramChatId: chat.telegramChatId.toString(),
      type: chat.type,
      title: chat.title,
      source: chat.source,
      lastMessageAt: chat.lastMessageAt ? chat.lastMessageAt.toISOString() : null,
      messageCount: chat.messageCount,
      createdAt: chat.createdAt.toISOString(),
      updatedAt: chat.updatedAt.toISOString(),
    };
  }

  async listChats(userId: string): Promise<ChatDto[]> {
    const chats = await this.prisma.chat.findMany({
      where: { userId },
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    });
    return chats.map((c) => this.toChatDto(c));
  }

  async getChat(userId: string, chatId: string) {
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, userId },
    });
    if (!chat) {
      throw new NotFoundException('Chat topilmadi');
    }
    const bounds = await this.prisma.message.aggregate({
      where: { chatId: chat.id },
      _min: { sentAt: true },
      _max: { sentAt: true },
    });
    return {
      ...this.toChatDto(chat),
      firstMessageAt: bounds._min.sentAt ? bounds._min.sentAt.toISOString() : null,
      latestMessageAt: bounds._max.sentAt ? bounds._max.sentAt.toISOString() : null,
    };
  }

  async getChatMedia(
    userId: string,
    chatId: string,
    params: { kind?: string; limit?: number } = {},
  ): Promise<{ items: ChatMediaItemDto[]; totalCount: number }> {
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, userId },
      select: { id: true },
    });
    if (!chat) {
      throw new NotFoundException('Chat topilmadi');
    }

    const limit = Math.min(Math.max(Number(params.limit) || 60, 12), 120);
    const kind = params.kind ?? 'all';
    const mediaTypeFilter =
      kind === 'photo'
        ? { in: ['photo'] }
        : kind === 'video'
          ? { in: ['video_file', 'animation'] }
          : kind === 'other'
            ? { notIn: ['photo', 'video_file', 'animation'] }
            : undefined;

    const where: Prisma.MessageAttachmentWhereInput = {
      message: { chatId: chat.id },
      blobId: { not: null },
      isMissing: false,
      ...(mediaTypeFilter ? { mediaType: mediaTypeFilter } : {}),
    };

    const [totalCount, rows] = await Promise.all([
      this.prisma.messageAttachment.count({ where }),
      this.prisma.messageAttachment.findMany({
        where,
        take: limit,
        orderBy: [{ message: { sentAt: 'desc' } }, { position: 'asc' }],
        select: {
          id: true,
          blobId: true,
          mediaType: true,
          originalFilename: true,
          width: true,
          height: true,
          durationSec: true,
          message: {
            select: {
              telegramMsgId: true,
              sentAt: true,
            },
          },
          blob: {
            select: {
              mimeType: true,
              thumbnailKey: true,
            },
          },
        },
      }),
    ]);

    return {
      totalCount,
      items: rows
        .filter((r): r is typeof r & { blobId: string } => r.blobId !== null)
        .map((r) => ({
          attachmentId: r.id,
          telegramMsgId: r.message.telegramMsgId.toString(),
          sentAt: r.message.sentAt.toISOString(),
          blobId: r.blobId,
          mediaType: r.mediaType,
          originalFilename: r.originalFilename,
          width: r.width,
          height: r.height,
          durationSec: r.durationSec,
          mimeType: r.blob?.mimeType ?? null,
          hasThumbnail: Boolean(r.blob?.thumbnailKey),
        })),
    };
  }

  async deleteChat(userId: string, chatId: string): Promise<{ ok: true }> {
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, userId },
      select: { id: true },
    });
    if (!chat) {
      throw new NotFoundException('Chat topilmadi');
    }

    const linkedBlobs = await this.prisma.messageAttachment.findMany({
      where: { message: { chatId: chat.id }, blobId: { not: null } },
      select: { blobId: true },
      distinct: ['blobId'],
    });
    const blobIds = linkedBlobs.map((b) => b.blobId).filter((id): id is string => Boolean(id));

    await this.prisma.chat.delete({ where: { id: chat.id } });

    if (blobIds.length > 0) {
      const orphaned = await this.prisma.mediaBlob.findMany({
        where: {
          id: { in: blobIds },
          userId,
          attachments: { none: {} },
        },
        select: { id: true, storageKey: true, thumbnailKey: true },
      });
      if (orphaned.length > 0) {
        await this.prisma.mediaBlob.deleteMany({
          where: { id: { in: orphaned.map((b) => b.id) }, userId },
        });
        await Promise.allSettled(
          orphaned.flatMap((b) => {
            const ops = [this.storage.delete(b.storageKey)];
            if (b.thumbnailKey) ops.push(this.storage.delete(b.thumbnailKey));
            return ops;
          }),
        );
      }
    }

    return { ok: true };
  }

  private parseCursorDate(raw: string): Date {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException('Noto‘g‘ri sana formati');
    }
    return d;
  }

  private parseBigIntParam(raw: string, name: string): bigint {
    try {
      return BigInt(raw);
    } catch {
      throw new BadRequestException(`Noto‘g‘ri ${name} qiymati`);
    }
  }

  async getMessages(
    userId: string,
    chatId: string,
    params: GetMessagesParams,
  ): Promise<MessagesPageDto> {
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, userId },
      select: { id: true },
    });
    if (!chat) {
      throw new NotFoundException('Chat topilmadi');
    }

    const limit = Math.min(Math.max(Number(params.limit) || 60, 10), 150);

    // 1. Jump around specific telegramMsgId (reply jump)
    if (params.aroundMsgId) {
      const targetMsgId = this.parseBigIntParam(params.aroundMsgId, 'aroundMsgId');
      const target = await this.prisma.message.findUnique({
        where: { chatId_telegramMsgId: { chatId, telegramMsgId: targetMsgId } },
        include: messageInclude,
      });
      if (!target) {
        throw new NotFoundException('Manba xabar topilmadi');
      }
      return this.loadWindowAround(chatId, target, limit);
    }

    // 2. Jump around calendar date (YYYY-MM-DD, UTC day start)
    if (params.aroundDate) {
      const dayStart = this.parseCursorDate(
        /^\d{4}-\d{2}-\d{2}$/.test(params.aroundDate)
          ? `${params.aroundDate}T00:00:00.000Z`
          : params.aroundDate,
      );
      let anchor = await this.prisma.message.findFirst({
        where: { chatId, sentAt: { gte: dayStart } },
        orderBy: [{ sentAt: 'asc' }, { telegramMsgId: 'asc' }],
        include: messageInclude,
      });
      if (!anchor) {
        anchor = await this.prisma.message.findFirst({
          where: { chatId },
          orderBy: [{ sentAt: 'desc' }, { telegramMsgId: 'desc' }],
          include: messageInclude,
        });
      }
      if (!anchor) {
        return this.emptyPage();
      }
      return this.loadWindowAround(chatId, anchor, limit);
    }

    // 3. Load newer messages after cursor
    if (params.afterSentAt && params.afterMsgId) {
      const afterDate = this.parseCursorDate(params.afterSentAt);
      const afterMsgId = this.parseBigIntParam(params.afterMsgId, 'afterMsgId');
      const rows = await this.prisma.message.findMany({
        where: {
          chatId,
          OR: [
            { sentAt: { gt: afterDate } },
            { sentAt: afterDate, telegramMsgId: { gt: afterMsgId } },
          ],
        },
        orderBy: [{ sentAt: 'asc' }, { telegramMsgId: 'asc' }],
        take: limit + 1,
        include: messageInclude,
      });
      const hasNewer = rows.length > limit;
      const items = rows.slice(0, limit);
      const hasOlder =
        items.length > 0 ? await this.existsOlderThan(chatId, items[0]) : false;
      return this.formatPage(chatId, items, hasOlder, hasNewer, null);
    }

    // 4. Load older messages before cursor (or default latest page)
    const hasBefore = Boolean(params.beforeSentAt && params.beforeMsgId);
    const where: Prisma.MessageWhereInput = { chatId };
    if (hasBefore) {
      const beforeDate = this.parseCursorDate(params.beforeSentAt!);
      const beforeMsgId = this.parseBigIntParam(params.beforeMsgId!, 'beforeMsgId');
      where.OR = [
        { sentAt: { lt: beforeDate } },
        { sentAt: beforeDate, telegramMsgId: { lt: beforeMsgId } },
      ];
    }

    const rowsDesc = await this.prisma.message.findMany({
      where,
      orderBy: [{ sentAt: 'desc' }, { telegramMsgId: 'desc' }],
      take: limit + 1,
      include: messageInclude,
    });
    const hasOlder = rowsDesc.length > limit;
    const items = rowsDesc.slice(0, limit).reverse();
    const hasNewer =
      hasBefore && items.length > 0
        ? await this.existsNewerThan(chatId, items[items.length - 1])
        : false;
    return this.formatPage(chatId, items, hasOlder, hasNewer, null);
  }

  private async loadWindowAround(
    chatId: string,
    anchor: MessageWithRelations,
    limit: number,
  ): Promise<MessagesPageDto> {
    const half = Math.floor(limit / 2);
    const [olderDesc, newerAsc] = await Promise.all([
      this.prisma.message.findMany({
        where: {
          chatId,
          OR: [
            { sentAt: { lt: anchor.sentAt } },
            { sentAt: anchor.sentAt, telegramMsgId: { lt: anchor.telegramMsgId } },
          ],
        },
        orderBy: [{ sentAt: 'desc' }, { telegramMsgId: 'desc' }],
        take: half + 1,
        include: messageInclude,
      }),
      this.prisma.message.findMany({
        where: {
          chatId,
          OR: [
            { sentAt: { gt: anchor.sentAt } },
            { sentAt: anchor.sentAt, telegramMsgId: { gt: anchor.telegramMsgId } },
          ],
        },
        orderBy: [{ sentAt: 'asc' }, { telegramMsgId: 'asc' }],
        take: half + 1,
        include: messageInclude,
      }),
    ]);

    const hasOlder = olderDesc.length > half;
    const hasNewer = newerAsc.length > half;
    const items = [
      ...olderDesc.slice(0, half).reverse(),
      anchor,
      ...newerAsc.slice(0, half),
    ];

    return this.formatPage(
      chatId,
      items,
      hasOlder,
      hasNewer,
      anchor.telegramMsgId.toString(),
    );
  }

  private async existsOlderThan(chatId: string, msg: MessageWithRelations): Promise<boolean> {
    const row = await this.prisma.message.findFirst({
      where: {
        chatId,
        OR: [
          { sentAt: { lt: msg.sentAt } },
          { sentAt: msg.sentAt, telegramMsgId: { lt: msg.telegramMsgId } },
        ],
      },
      select: { id: true },
    });
    return row !== null;
  }

  private async existsNewerThan(chatId: string, msg: MessageWithRelations): Promise<boolean> {
    const row = await this.prisma.message.findFirst({
      where: {
        chatId,
        OR: [
          { sentAt: { gt: msg.sentAt } },
          { sentAt: msg.sentAt, telegramMsgId: { gt: msg.telegramMsgId } },
        ],
      },
      select: { id: true },
    });
    return row !== null;
  }

  private emptyPage(): MessagesPageDto {
    return {
      items: [],
      hasOlder: false,
      hasNewer: false,
      oldestCursor: null,
      newestCursor: null,
      anchorTelegramMsgId: null,
    };
  }

  private async formatPage(
    chatId: string,
    rows: MessageWithRelations[],
    hasOlder: boolean,
    hasNewer: boolean,
    anchorTelegramMsgId: string | null,
  ): Promise<MessagesPageDto> {
    if (rows.length === 0) {
      return this.emptyPage();
    }

    // Batch-resolve reply previews (no N+1)
    const replyIds = Array.from(
      new Set(
        rows
          .map((m) => m.replyToMsgId)
          .filter((id): id is bigint => id !== null && id !== undefined),
      ),
    );
    const replyMap = new Map<string, ReplyPreviewDto>();
    if (replyIds.length > 0) {
      const replied = await this.prisma.message.findMany({
        where: { chatId, telegramMsgId: { in: replyIds } },
        select: {
          telegramMsgId: true,
          plainText: true,
          sender: { select: { displayName: true } },
          attachments: { select: { id: true }, take: 1 },
        },
      });
      for (const r of replied) {
        replyMap.set(r.telegramMsgId.toString(), {
          telegramMsgId: r.telegramMsgId.toString(),
          senderName: r.sender?.displayName ?? null,
          plainText: r.plainText.slice(0, 140),
          hasMedia: r.attachments.length > 0,
        });
      }
    }

    const items: MessageDto[] = rows.map((m) => {
      const replyKey = m.replyToMsgId !== null ? m.replyToMsgId.toString() : null;
      return {
        id: m.id,
        chatId: m.chatId,
        telegramMsgId: m.telegramMsgId.toString(),
        msgType: m.msgType,
        serviceAction: m.serviceAction,
        sender: m.sender
          ? {
              id: m.sender.id,
              telegramSenderId: m.sender.telegramSenderId,
              displayName: m.sender.displayName,
              username: m.sender.username,
              isBot: m.sender.isBot,
            }
          : null,
        replyToMsgId: replyKey,
        replyPreview: replyKey ? replyMap.get(replyKey) ?? null : null,
        forwardedFrom: m.forwardedFrom,
        sentAt: m.sentAt.toISOString(),
        editedAt: m.editedAt ? m.editedAt.toISOString() : null,
        plainText: m.plainText,
        textEntities: Array.isArray(m.textEntities)
          ? (m.textEntities as Array<{ type: string; text: string; href?: string }>)
          : null,
        inlineButtons: Array.isArray(m.inlineButtons)
          ? (m.inlineButtons as Array<Array<{ type: string; text: string; data?: string }>>)
          : null,
        attachments: m.attachments.map((att) => ({
          id: att.id,
          blobId: att.blobId,
          position: att.position,
          mediaType: att.mediaType,
          originalFilename: att.originalFilename,
          isMissing: att.isMissing,
          width: att.width,
          height: att.height,
          durationSec: att.durationSec,
          expectedSize: bigIntToString(att.expectedSize),
          mimeType: att.blob?.mimeType ?? null,
          hasThumbnail: Boolean(att.blob?.thumbnailKey),
        })),
      };
    });

    const first = items[0];
    const last = items[items.length - 1];
    return {
      items,
      hasOlder,
      hasNewer,
      oldestCursor: { sentAt: first.sentAt, telegramMsgId: first.telegramMsgId },
      newestCursor: { sentAt: last.sentAt, telegramMsgId: last.telegramMsgId },
      anchorTelegramMsgId,
    };
  }
}
