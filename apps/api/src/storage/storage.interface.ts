import type { Readable } from 'node:stream';

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');

export interface StorageReadRange {
  start: number;
  end?: number;
}

export interface StorageService {
  put(key: string, data: Buffer | Readable): Promise<{ sizeBytes: number }>;
  getStream(key: string, range?: StorageReadRange): Promise<Readable>;
  stat(key: string): Promise<{ sizeBytes: number } | null>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}
