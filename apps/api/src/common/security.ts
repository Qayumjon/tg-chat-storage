import path from 'node:path';

const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:', 'tg:']);

export function isSafeExternalUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return ALLOWED_URL_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Normalizes a relative path coming from a Telegram ZIP or result.json.
 * Returns null if the path attempts traversal, is absolute, or contains null bytes.
 */
export function sanitizeExportRelPath(rawPath: string | undefined | null): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  if (rawPath.includes('\0')) return null;

  const replaced = rawPath.replace(/\\/g, '/').trim();
  if (!replaced) return null;
  if (replaced.startsWith('/') || /^[a-zA-Z]:/.test(replaced)) return null;

  const segments = replaced.split('/');
  const cleanSegments: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') return null;
    cleanSegments.push(seg);
  }
  if (cleanSegments.length === 0) return null;
  return cleanSegments.join('/');
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'application/pdf': '.pdf',
};

const SAFE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp4',
  '.webm',
  '.ogg',
  '.mp3',
  '.m4a',
  '.pdf',
  '.zip',
  '.txt',
]);

export function safeExtension(mimeType: string, sourcePath?: string): string {
  const fromMime = MIME_EXT_MAP[mimeType.toLowerCase()];
  if (fromMime) return fromMime;
  if (sourcePath) {
    const ext = path.extname(sourcePath).toLowerCase();
    if (SAFE_EXTENSIONS.has(ext)) return ext === '.jpeg' ? '.jpg' : ext;
  }
  return '.bin';
}

const INLINE_SAFE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
]);

export function isInlineSafeMimeType(mimeType: string): boolean {
  return INLINE_SAFE_MIMES.has(mimeType.toLowerCase());
}

export function guessMimeTypeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.ogg':
    case '.oga':
      return 'audio/ogg';
    case '.mp3':
      return 'audio/mpeg';
    case '.m4a':
      return 'audio/mp4';
    case '.pdf':
      return 'application/pdf';
    default:
      return 'application/octet-stream';
  }
}

export function isFileNotIncludedMarker(value: string | undefined | null): boolean {
  if (!value || typeof value !== 'string') return false;
  return value.startsWith('(File not included') || value.startsWith('(File exceeds maximum size');
}
