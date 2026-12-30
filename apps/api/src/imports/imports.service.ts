import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import type { ImportJobDto } from '../common/serialize';
import {
  IMPORT_JOB_PROCESS,
  IMPORT_QUEUE_NAME,
  type ImportJobPayload,
} from './import-queue.constants';

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(IMPORT_QUEUE_NAME) private readonly queue: Queue<ImportJobPayload>,
  ) {}

  private toDto(job: {
    id: string;
    chatId: string | null;
    status: string;
    originalName: string | null;
    processedCount: number;
    skippedCount: number;
    totalCount: number | null;
    errorLog: string | null;
    startedAt: Date | null;
    finishedAt: Date | null;
    createdAt: Date;
    chat?: { title: string } | null;
  }): ImportJobDto {
    return {
      id: job.id,
      chatId: job.chatId,
      chatTitle: job.chat?.title ?? null,
      status: job.status,
      originalName: job.originalName,
      processedCount: job.processedCount,
      skippedCount: job.skippedCount,
      totalCount: job.totalCount,
      errorLog: job.errorLog,
      startedAt: job.startedAt ? job.startedAt.toISOString() : null,
      finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null,
      createdAt: job.createdAt.toISOString(),
    };
  }

  async enqueueImport(
    userId: string,
    filePath: string,
    originalName: string,
    fileKind: 'zip' | 'json',
  ): Promise<ImportJobDto> {
    const jobRecord = await this.prisma.importJob.create({
      data: {
        userId,
        status: 'queued',
        originalName,
      },
      include: { chat: { select: { title: true } } },
    });

    await this.queue.add(
      IMPORT_JOB_PROCESS,
      {
        importJobId: jobRecord.id,
        userId,
        filePath,
        fileKind,
        originalName,
      },
      {
        jobId: jobRecord.id,
        attempts: 1,
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    );

    return this.toDto(jobRecord);
  }

  async listJobs(userId: string): Promise<ImportJobDto[]> {
    const jobs = await this.prisma.importJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { chat: { select: { title: true } } },
    });
    return jobs.map((j) => this.toDto(j));
  }

  async getJob(userId: string, id: string): Promise<ImportJobDto> {
    const job = await this.prisma.importJob.findFirst({
      where: { id, userId },
      include: { chat: { select: { title: true } } },
    });
    if (!job) throw new NotFoundException('Import vazifasi topilmadi');
    return this.toDto(job);
  }
}
