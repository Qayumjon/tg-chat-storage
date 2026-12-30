import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { getEnv } from '../common/env';
import { ImportsService } from './imports.service';

const uploadDir = path.resolve(getEnv().UPLOAD_TEMP_DIR);
fs.mkdirSync(uploadDir, { recursive: true });

@Controller('imports')
@UseGuards(AuthGuard)
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          fs.mkdirSync(uploadDir, { recursive: true });
          cb(null, uploadDir);
        },
        filename: (_req, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase();
          const safeExt = ext === '.zip' || ext === '.json' ? ext : '.upload';
          cb(null, `${crypto.randomUUID()}${safeExt}`);
        },
      }),
      limits: {
        fileSize: getEnv().MAX_UPLOAD_BYTES,
      },
      fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext === '.zip' || ext === '.json') {
          cb(null, true);
        } else {
          cb(new BadRequestException('Faqat .zip yoki .json eksport fayli qabul qilinadi'), false);
        }
      },
    }),
  )
  async upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Yuklash uchun .zip yoki result.json faylini tanlang');
    }
    const ext = path.extname(file.originalname).toLowerCase();
    const fileKind = ext === '.zip' ? 'zip' : 'json';
    return this.importsService.enqueueImport(user.id, file.path, file.originalname, fileKind);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.importsService.listJobs(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.importsService.getJob(user.id, id);
  }
}
