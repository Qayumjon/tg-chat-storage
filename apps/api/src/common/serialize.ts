export function bigIntToString(value: bigint | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return value.toString();
}

export interface ChatDto {
  id: string;
  telegramChatId: string;
  type: string;
  title: string;
  source: string;
  lastMessageAt: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SenderDto {
  id: string;
  telegramSenderId: string;
  displayName: string;
  username: string | null;
  isBot: boolean;
}

export interface AttachmentDto {
  id: string;
  blobId: string | null;
  position: number;
  mediaType: string;
  originalFilename: string | null;
  isMissing: boolean;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  expectedSize: string | null;
  mimeType: string | null;
  hasThumbnail: boolean;
}

export interface ReplyPreviewDto {
  telegramMsgId: string;
  senderName: string | null;
  plainText: string;
  hasMedia: boolean;
}

export interface MessageDto {
  id: string;
  chatId: string;
  telegramMsgId: string;
  msgType: string;
  serviceAction: string | null;
  sender: SenderDto | null;
  replyToMsgId: string | null;
  replyPreview: ReplyPreviewDto | null;
  forwardedFrom: string | null;
  sentAt: string;
  editedAt: string | null;
  plainText: string;
  textEntities: Array<{ type: string; text: string; href?: string }> | null;
  inlineButtons: Array<Array<{ type: string; text: string; data?: string }>> | null;
  attachments: AttachmentDto[];
}

export interface ImportJobDto {
  id: string;
  chatId: string | null;
  chatTitle: string | null;
  status: string;
  originalName: string | null;
  processedCount: number;
  skippedCount: number;
  totalCount: number | null;
  errorLog: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}
