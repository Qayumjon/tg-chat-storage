# Telegram Chat Archive & Visualizer (MVP)

Telegram chatlarini saqlaydigan va vizual ko‘rsatadigan monorepo loyiha (`Vite + React + TanStack Virtual`, `NestJS + BullMQ + Redis`, `PostgreSQL + Prisma`, `StorageService`).

## Struktura

- `apps/api` — NestJS REST API, standalone BullMQ worker (`src/worker.ts`), Prisma sxemasi va `100 000` xabarli seed skript.
- `apps/web` — Vite + React + TypeScript + Tailwind v4 + TanStack Query + Zustand + TanStack Virtual + Lightbox.
- `docker-compose.yml` — `postgres`, `redis`, `api`, `worker`, `web`.

## 1. Docker Compose bilan ishga tushirish (tavsiya etiladi)

```bash
cp .env.example .env
# .env ichida JWT_SECRET va ADMIN_PASSWORD ni o‘zgartiring
docker compose up --build
```

Sayt: `http://localhost:8080`
API: `http://localhost:3000/api/health`

### 100 000 ta sintetik xabar bilan stress-test seed

```bash
docker compose exec api npm run seed
```

## 2. Lokal ishga tushirish (Node 22+, PostgreSQL 16+, Redis 7+)

```bash
cp .env.example .env
npm install
npm run prisma:generate
npm run prisma:migrate
npm run seed        # Admin user + 100 000 xabarli test chat
```

Alohida terminallarda:

```bash
npm run dev:api     # http://localhost:3000/api
npm run dev:worker  # BullMQ import worker
npm run dev:web     # http://localhost:5173
```

## 3. Tekshirish va testlar

```bash
npm run test:api    # Streaming parser va xavfsizlik unit testlari
npm run build       # API va Web TypeScript + Vite build
```

## Eksport yuklash

Telegram Desktop → kerakli chat → `⋮` → **Export chat history** → **Machine-readable JSON**.
Olingan eksport papkasini `.zip` qilib (yoki faqat `result.json` ni) `/import` sahifasida yuklang.
- Bir import ichida takroriy rasm yo‘llari (`exportPath → blobId`) keshlanadi.
- Qayta import qilinganda `UNIQUE(chat_id, telegram_msg_id)` tufayli dublikatlar qo‘shilmaydi.
