import { Body, Controller, Get, HttpCode, Post, Res, UseGuards, BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { getEnv } from '../common/env';
import { AuthGuard } from './auth.guard';
import { AUTH_COOKIE_NAME, AuthService } from './auth.service';
import { AuthUser, CurrentUser } from './current-user.decorator';

const loginSchema = z.object({
  email: z.string().min(3),
  password: z.string().min(1),
});

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Email va parolni kiriting');
    }
    const { user, token } = await this.authService.login(parsed.data.email, parsed.data.password);
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: getEnv().COOKIE_SECURE,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
    return { user };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }
}
