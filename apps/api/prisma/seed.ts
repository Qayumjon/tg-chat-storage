import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '@prisma/client';
import { Pool } from 'pg';
import { getEnv } from '../src/common/env';
import { LocalDiskStorageService } from '../src/storage/local-disk.storage';

const TOTAL_MESSAGES = Number(process.env.SEED_MESSAGE_COUNT ?? 100_000);
const BATCH_SIZE = 1000;
const SYNTHETIC_CHAT_ID = 999000111222n;

const SAMPLE_SNIPPETS = [
  'Salom! Bugungi vazifalar tayyormi?',
  'Ha, frontend qismini tugatdim, hozir virtual scroll stress-testini tekshiryapman.',
  'TanStack Virtual bilan 100 000 ta xabarda ham scroll silliq ishlashi kerak. Rasm o‘lchamlarini oldindan berish muhim!',
  'Uzoq xabar namunasi:\n1. Har bir chat user_id bilan ajratilgan.\n2. Fayllar StorageService orqali saqlanadi.\n3. Bazada faqat storage_key turadi.\n4. Import worker jarayonida stream-json va yauzl bilan ishlaydi.',
  'Ok, rahmat 👍',
  'Bu xabarni ko‘ring, dizayn haqida fikringiz qanday? Agar ma’qul bo‘lsa keyingi bosqichda ovozli xabarlarni ham qo‘shamiz.',
  'Hujjatni yangilab qo‘ydim. Ko‘rib chiqib xabar bering.',
  'Qisqa javob.',
  'Bugun kechqurun uchrashuv soat 20:00 da bo‘ladi. Linkni shu chatga tashlayman.',
  'Docker Compose orqali PostgreSQL, Redis, API, Worker va Web bitta buyruqda ishga tushadi.',
];

const PHOTO_PRESETS = [
  { width: 1200, height: 800, bg: { r: 32, g: 82, b: 149 } }, // Landscape
  { width: 800, height: 1200, bg: { r: 46, g: 125, b: 95 } }, // Portrait
  { width: 1000, height: 1000, bg: { r: 108, g: 64, b: 158 } }, // Square
  { width: 1400, height: 600, bg: { r: 184, g: 92, b: 56 } }, // Wide banner
  { width: 720, height: 1080, bg: { r: 42, g: 98, b: 120 } }, // Tall portrait
];

async function generateSamplePhotos(
  prisma: PrismaClient,
  storage: LocalDiskStorageService,
  userId: string,
) {
  const blobs: Array<{ id: string; width: number; height: number }> = [];
  for (let i = 0; i < PHOTO_PRESETS.length; i++) {
    const p = PHOTO_PRESETS[i];
    const svg = `<svg width="${p.width}" height="${p.height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="rgb(${p.bg.r},${p.bg.g},${p.bg.b})" />
          <stop offset="100%" stop-color="rgb(${Math.max(p.bg.r - 24, 0)},${Math.min(p.bg.g + 42, 255)},${Math.min(p.bg.b + 55, 255)})" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)" />
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="64" fill="rgba(255,255,255,0.88)">
        Sample ${i + 1} (${p.width}x${p.height})
      </text>
    </svg>`;
    const fullBuf = await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
    const thumbBuf = await sharp(fullBuf)
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();

    const storageKey = `${userId}/seed/${crypto.randomUUID()}.jpg`;
    const thumbnailKey = `${userId}/seed-thumbs/${crypto.randomUUID()}.webp`;
    await storage.put(storageKey, fullBuf);
    await storage.put(thumbnailKey, thumbBuf);

    const blob = await prisma.mediaBlob.create({
      data: {
        userId,
        storageKey,
        thumbnailKey,
        mimeType: 'image/jpeg',
        sizeBytes: BigInt(fullBuf.length),
        width: p.width,
        height: p.height,
      },
      select: { id: true, width: true, height: true },
    });
    blobs.push({ id: blob.id, width: blob.width ?? p.width, height: blob.height ?? p.height });
  }
  return blobs;
}

async function main() {
  const env = getEnv();
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });
  const storage = new LocalDiskStorageService();

  try {
    const email = env.ADMIN_EMAIL.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 12);
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, passwordHash },
    });
    console.log(`Admin user ready: ${user.email}`);

    const chat = await prisma.chat.upsert({
      where: {
        userId_telegramChatId: {
          userId: user.id,
          telegramChatId: SYNTHETIC_CHAT_ID,
        },
      },
      update: {},
      create: {
        userId: user.id,
        telegramChatId: SYNTHETIC_CHAT_ID,
        type: 'private_supergroup',
        title: `Stress Test (${TOTAL_MESSAGES.toLocaleString('en-US')} xabar)`,
        source: 'export',
      },
    });

    const existingCount = await prisma.message.count({ where: { chatId: chat.id } });
    if (existingCount >= TOTAL_MESSAGES) {
      console.log(`Chat already has ${existingCount} messages, skipping seed.`);
      return;
    }

    const senderDefs = [
      { telegramSenderId: 'user10001', displayName: 'Sardor', isBot: false },
      { telegramSenderId: 'user10002', displayName: 'Dilnoza', isBot: false },
      { telegramSenderId: 'user10003', displayName: 'Azizbek', isBot: false },
      { telegramSenderId: 'user10004', displayName: 'Archive Bot', isBot: true },
    ];
    const senders: Array<{ id: string; telegramSenderId: string }> = [];
    for (const s of senderDefs) {
      const row = await prisma.sender.upsert({
        where: { userId_telegramSenderId: { userId: user.id, telegramSenderId: s.telegramSenderId } },
        update: {},
        create: { userId: user.id, ...s },
        select: { id: true, telegramSenderId: true },
      });
      senders.push(row);
    }

    const samplePhotos = await generateSamplePhotos(prisma, storage, user.id);
    const startUnix = Math.floor(new Date('2024-01-01T08:00:00Z').getTime() / 1000);
    const t0 = Date.now();

    for (let offset = 0; offset < TOTAL_MESSAGES; offset += BATCH_SIZE) {
      const count = Math.min(BATCH_SIZE, TOTAL_MESSAGES - offset);
      const msgRows: Prisma.MessageCreateManyInput[] = [];
      const photoTargets: Array<{ telegramMsgId: bigint; presetIdx: number }> = [];

      for (let i = 0; i < count; i++) {
        const idx = offset + i + 1;
        const msgId = BigInt(idx);
        const sender = senders[idx % senders.length];
        const sentAt = new Date((startUnix + idx * 420) * 1000);
        const baseText = SAMPLE_SNIPPETS[idx % SAMPLE_SNIPPETS.length];
        const isLong = idx % 17 === 0;
        const text = isLong
          ? `${baseText}\n\nQo‘shimcha tafsilot #${idx}: ${SAMPLE_SNIPPETS[(idx + 3) % SAMPLE_SNIPPETS.length]} ${SAMPLE_SNIPPETS[(idx + 5) % SAMPLE_SNIPPETS.length]}`
          : `[#${idx}] ${baseText}`;
        const entities: Array<{ type: string; text: string; href?: string }> =
          idx % 11 === 0
            ? [
                { type: 'bold', text: `[#${idx}] ` },
                { type: 'plain', text: baseText + ' ' },
                { type: 'text_link', text: 'Batafsil', href: 'https://example.com/docs' },
              ]
            : [{ type: 'plain', text }];

        const replyToMsgId = idx > 15 && idx % 6 === 0 ? BigInt(idx - (idx % 12) - 1) : null;
        const isPhoto = idx % 20 === 0;
        if (isPhoto) {
          photoTargets.push({ telegramMsgId: msgId, presetIdx: (idx / 20) % samplePhotos.length });
        }

        msgRows.push({
          chatId: chat.id,
          telegramMsgId: msgId,
          msgType: idx % 250 === 0 ? 'service' : 'message',
          serviceAction: idx % 250 === 0 ? 'pin_message' : null,
          senderId: sender.id,
          replyToMsgId,
          sentAt,
          plainText: entities.map((e) => e.text).join(''),
          textEntities: entities as unknown as Prisma.InputJsonValue,
          inlineButtons:
            sender.telegramSenderId === 'user10004' && idx % 8 === 0
              ? ([
                  [{ type: 'url', text: 'Hujjatni ochish', data: 'https://example.com' }],
                ] as unknown as Prisma.InputJsonValue)
              : undefined,
          searchTextNorm: entities.map((e) => e.text).join('').toLowerCase(),
          rawJson: { id: idx, seed: true } as unknown as Prisma.InputJsonValue,
        });
      }

      await prisma.message.createMany({ data: msgRows, skipDuplicates: true });

      if (photoTargets.length > 0) {
        const created = await prisma.message.findMany({
          where: { chatId: chat.id, telegramMsgId: { in: photoTargets.map((p) => p.telegramMsgId) } },
          select: { id: true, telegramMsgId: true },
        });
        const idMap = new Map(created.map((r) => [r.telegramMsgId.toString(), r.id]));
        const attRows: Prisma.MessageAttachmentCreateManyInput[] = [];
        for (const t of photoTargets) {
          const messageId = idMap.get(t.telegramMsgId.toString());
          if (!messageId) continue;
          const blob = samplePhotos[t.presetIdx];
          attRows.push({
            messageId,
            blobId: blob.id,
            position: 0,
            mediaType: 'photo',
            originalFilename: `sample_${t.presetIdx + 1}.jpg`,
            isMissing: false,
            width: blob.width,
            height: blob.height,
          });
        }
        await prisma.messageAttachment.createMany({ data: attRows, skipDuplicates: true });
      }

      if ((offset + count) % 10_000 === 0 || offset + count === TOTAL_MESSAGES) {
        console.log(`Seeded ${offset + count}/${TOTAL_MESSAGES} messages (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      }
    }

    const stats = await prisma.message.aggregate({
      where: { chatId: chat.id },
      _count: { id: true },
      _max: { sentAt: true },
    });
    await prisma.chat.update({
      where: { id: chat.id },
      data: { messageCount: stats._count.id, lastMessageAt: stats._max.sentAt },
    });

    console.log(`Done! Total messages in stress-test chat: ${stats._count.id}`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main();
