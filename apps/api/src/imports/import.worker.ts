import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { IMPORT_QUEUE_NAME, type ImportJobPayload } from './import-queue.constants';
import { ImportProcessorService } from './import-processor.service';

@Processor(IMPORT_QUEUE_NAME, { concurrency: 1 })
export class ImportWorker extends WorkerHost {
  constructor(private readonly processor: ImportProcessorService) {
    super();
  }

  async process(job: Job<ImportJobPayload>): Promise<void> {
    await this.processor.process(job.data);
  }
}
