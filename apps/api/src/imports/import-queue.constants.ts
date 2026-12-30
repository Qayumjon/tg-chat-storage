export const IMPORT_QUEUE_NAME = 'telegram-import';
export const IMPORT_JOB_PROCESS = 'process-export';

export interface ImportJobPayload {
  importJobId: string;
  userId: string;
  filePath: string;
  fileKind: 'zip' | 'json';
  originalName: string;
}
