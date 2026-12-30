import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { getEnv } from './common/env';
import { IMPORT_QUEUE_NAME } from './imports/import-queue.constants';
import { ImportProcessorService } from './imports/import-processor.service';
import { ImportWorker } from './imports/import.worker';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';

const env = getEnv();

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    BullModule.forRoot({
      connection: {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD || undefined,
      },
    }),
    BullModule.registerQueue({
      name: IMPORT_QUEUE_NAME,
    }),
  ],
  providers: [ImportProcessorService, ImportWorker],
})
export class WorkerModule {}
