export interface AuthUser {
  id: string;
  email: string;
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

export interface ChatDetailDto extends ChatDto {
  firstMessageAt: string | null;
  latestMessageAt: string | null;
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

export interface TextEntity {
  type: string;
  text: string;
  href?: string;
}

export interface InlineButton {
  type: string;
  text: string;
  data?: string;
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
  textEntities: TextEntity[] | null;
  inlineButtons: InlineButton[][] | null;
  attachments: AttachmentDto[];
}

export interface MessageCursor {
  sentAt: string;
  telegramMsgId: string;
}

export interface MessagesPageDto {
  items: MessageDto[];
  hasOlder: boolean;
  hasNewer: boolean;
  oldestCursor: MessageCursor | null;
  newestCursor: MessageCursor | null;
  anchorTelegramMsgId: string | null;
}

export interface ChatMediaItemDto {
  attachmentId: string;
  telegramMsgId: string;
  sentAt: string;
  blobId: string;
  mediaType: string;
  originalFilename: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  mimeType: string | null;
  hasThumbnail: boolean;
}

export interface ImportJobDto {
  id: string;
  chatId: string | null;
  chatTitle: string | null;
  status: 'queued' | 'parsing' | 'done' | 'failed' | string;
  originalName: string | null;
  processedCount: number;
  skippedCount: number;
  totalCount: number | null;
  errorLog: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}
