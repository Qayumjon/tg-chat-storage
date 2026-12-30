import { BullModule } from '@nestjs/bullmq';
import { Controller, Get, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ChatsModule } from './chats/chats.module';
import { getEnv } from './common/env';
import { ImportsModule } from './imports/imports.module';
import { MediaModule } from './media/media.module';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', time: new Date().toISOString() };
  }
}

const env = getEnv();

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    AuthModule,
    BullModule.forRoot({
      connection: {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD || undefined,
      },
    }),
    ChatsModule,
    MediaModule,
    ImportsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
