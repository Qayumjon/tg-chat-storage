import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import { isInlineSafeMimeType } from '../common/security';

@Controller('media')
@UseGuards(AuthGuard)
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  @Get(':blobId/thumb')
  async getThumbnail(
    @CurrentUser() user: AuthUser,
    @Param('blobId', ParseUUIDPipe) blobId: string,
    @Res() res: Response,
  ) {
    const blob = await this.prisma.mediaBlob.findFirst({
      where: { id: blobId, userId: user.id },
      select: { thumbnailKey: true, storageKey: true, mimeType: true },
    });
    if (!blob) throw new NotFoundException('Media topilmadi');

    const key = blob.thumbnailKey ?? (blob.mimeType.startsWith('image/') ? blob.storageKey : null);
    if (!key) throw new NotFoundException('Preview mavjud emas');

    const st = await this.storage.stat(key);
    if (!st) throw new NotFoundException('Fayl omborda topilmadi');

    const contentType = blob.thumbnailKey ? 'image/webp' : blob.mimeType;
    res.setHeader('Content-Type', isInlineSafeMimeType(contentType) ? contentType : 'application/octet-stream');
    res.setHeader('Content-Length', st.sizeBytes.toString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=604800, immutable');

    const stream = await this.storage.getStream(key);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
      else res.end();
    });
    stream.pipe(res);
  }

  @Get(':blobId')
  async getOriginal(
    @CurrentUser() user: AuthUser,
    @Param('blobId', ParseUUIDPipe) blobId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const blob = await this.prisma.mediaBlob.findFirst({
      where: { id: blobId, userId: user.id },
      select: { storageKey: true, mimeType: true, sizeBytes: true },
    });
    if (!blob) throw new NotFoundException('Media topilmadi');

    const st = await this.storage.stat(blob.storageKey);
    if (!st) throw new NotFoundException('Fayl omborda topilmadi');

    const total = st.sizeBytes;
    const inlineSafe = isInlineSafeMimeType(blob.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', inlineSafe ? blob.mimeType : 'application/octet-stream');
    res.setHeader('Content-Disposition', inlineSafe ? 'inline' : 'attachment');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=604800, immutable');

    const rangeHeader = req.headers.range;
    if (rangeHeader && inlineSafe) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        if (start >= 0 && start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', (end - start + 1).toString());
          const stream = await this.storage.getStream(blob.storageKey, { start, end });
          stream.on('error', () => res.end());
          stream.pipe(res);
          return;
        }
      }
      res.status(416);
      res.setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }

    res.setHeader('Content-Length', total.toString());
    const stream = await this.storage.getStream(blob.storageKey);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
      else res.end();
    });
    stream.pipe(res);
  }
}
