import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Injectable, Logger, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getEnv } from '../common/env';
import type { AuthUser } from './current-user.decorator';

export const AUTH_COOKIE_NAME = 'tg_archive_token';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 kun

interface TokenPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureAdminUser();
    } catch (err) {
      this.logger.warn(
        `Could not ensure admin user at startup (DB may not be migrated yet): ${(err as Error).message}`,
      );
    }
  }

  async ensureAdminUser(): Promise<AuthUser> {
    const env = getEnv();
    const email = env.ADMIN_EMAIL.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      return { id: existing.id, email: existing.email };
    }
    const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 12);
    const created = await this.prisma.user.create({
      data: { email, passwordHash },
    });
    this.logger.log(`Seeded single-account admin user: ${email}`);
    return { id: created.id, email: created.email };
  }

  async login(emailRaw: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const email = emailRaw.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('Email yoki parol noto‘g‘ri');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Email yoki parol noto‘g‘ri');
    }
    const authUser: AuthUser = { id: user.id, email: user.email };
    return { user: authUser, token: this.signToken(authUser) };
  }

  signToken(user: AuthUser): string {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        sub: user.id,
        email: user.email,
        iat: now,
        exp: now + TOKEN_TTL_SECONDS,
      } satisfies TokenPayload),
    );
    const sig = this.hmac(`${header}.${payload}`);
    return `${header}.${payload}.${sig}`;
  }

  verifyToken(token: string): AuthUser {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Yaroqsiz token');
    }
    const [header, payload, signature] = parts;
    const expected = this.hmac(`${header}.${payload}`);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Token imzosi noto‘g‘ri');
    }
    let decoded: TokenPayload;
    try {
      decoded = JSON.parse(base64UrlDecode(payload)) as TokenPayload;
    } catch {
      throw new UnauthorizedException('Token o‘qib bo‘lmadi');
    }
    if (!decoded.sub || !decoded.email || typeof decoded.exp !== 'number') {
      throw new UnauthorizedException('Token ma’lumotlari to‘liq emas');
    }
    if (decoded.exp < Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException('Sessiya muddati tugagan');
    }
    return { id: decoded.sub, email: decoded.email };
  }

  private hmac(data: string): string {
    return base64UrlEncode(
      crypto.createHmac('sha256', getEnv().JWT_SECRET).update(data).digest(),
    );
  }
}
