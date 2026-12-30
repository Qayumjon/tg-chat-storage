import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable } from '@nestjs/common';
import { getEnv } from '../common/env';
import type { StorageReadRange, StorageService } from './storage.interface';

@Injectable()
export class LocalDiskStorageService implements StorageService {
  private readonly baseDir: string;

  constructor() {
    this.baseDir = path.resolve(getEnv().STORAGE_DIR);
  }

  private resolveSafePath(storageKey: string): string {
    if (!storageKey || storageKey.includes('\0') || storageKey.includes('\\')) {
      throw new Error(`Invalid storage key: ${storageKey}`);
    }
    if (storageKey.startsWith('/') || /^[a-zA-Z]:/.test(storageKey)) {
      throw new Error(`Absolute storage key rejected: ${storageKey}`);
    }
    const normalized = path.posix.normalize(storageKey);
    if (normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) {
      throw new Error(`Path traversal in storage key rejected: ${storageKey}`);
    }
    const resolved = path.resolve(this.baseDir, normalized);
    if (resolved !== this.baseDir && !resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error(`Storage key escapes base directory: ${storageKey}`);
    }
    return resolved;
  }

  async put(key: string, data: Buffer | Readable): Promise<{ sizeBytes: number }> {
    const destPath = this.resolveSafePath(key);
    await fsp.mkdir(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.${crypto.randomUUID()}.tmp`;

    try {
      if (Buffer.isBuffer(data)) {
        await fsp.writeFile(tmpPath, data);
        await fsp.rename(tmpPath, destPath);
        return { sizeBytes: data.length };
      }
      const writeStream = fs.createWriteStream(tmpPath);
      await pipeline(data, writeStream);
      const st = await fsp.stat(tmpPath);
      await fsp.rename(tmpPath, destPath);
      return { sizeBytes: st.size };
    } catch (err) {
      await fsp.rm(tmpPath, { force: true }).catch(() => undefined);
      throw err;
    }
  }

  async getStream(key: string, range?: StorageReadRange): Promise<Readable> {
    const filePath = this.resolveSafePath(key);
    return fs.createReadStream(
      filePath,
      range ? { start: range.start, end: range.end } : undefined,
    );
  }

  async stat(key: string): Promise<{ sizeBytes: number } | null> {
    try {
      const filePath = this.resolveSafePath(key);
      const st = await fsp.stat(filePath);
      return st.isFile() ? { sizeBytes: st.size } : null;
    } catch {
      return null;
    }
  }

  async exists(key: string): Promise<boolean> {
    return (await this.stat(key)) !== null;
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await fsp.rm(filePath, { force: true });
  }
}
