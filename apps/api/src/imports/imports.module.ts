import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { IMPORT_QUEUE_NAME } from './import-queue.constants';
import { ImportProcessorService } from './import-processor.service';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: IMPORT_QUEUE_NAME,
    }),
  ],
  controllers: [ImportsController],
  providers: [ImportsService, ImportProcessorService],
  exports: [ImportsService, ImportProcessorService],
})
export class ImportsModule {}
