import type {
  AuthUser,
  ChatDetailDto,
  ChatDto,
  ChatMediaItemDto,
  ImportJobDto,
  MessagesPageDto,
} from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
  });

  if (!res.ok) {
    let message = `So‘rov xatosi (${res.status})`;
    try {
      const json = (await res.json()) as { message?: string | string[] };
      if (Array.isArray(json.message)) message = json.message.join(', ');
      else if (typeof json.message === 'string') message = json.message;
    } catch {
      // ignore parse failure
    }
    throw new ApiError(res.status, message);
  }

  return (await res.json()) as T;
}

export const api = {
  auth: {
    me: () => request<{ user: AuthUser }>('/api/auth/me'),
    login: (email: string, password: string) =>
      request<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }),
    logout: () =>
      request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  },
  chats: {
    list: () => request<ChatDto[]>('/api/chats'),
    get: (id: string) => request<ChatDetailDto>(`/api/chats/${id}`),
    media: (id: string, params: { kind?: string; limit?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.kind) sp.set('kind', params.kind);
      if (params.limit) sp.set('limit', String(params.limit));
      const qs = sp.toString();
      return request<{ items: ChatMediaItemDto[]; totalCount: number }>(
        `/api/chats/${id}/media${qs ? `?${qs}` : ''}`,
      );
    },
    remove: (id: string) =>
      request<{ ok: true }>(`/api/chats/${id}`, { method: 'DELETE' }),
    messages: (
      chatId: string,
      params: {
        limit?: number;
        beforeSentAt?: string;
        beforeMsgId?: string;
        afterSentAt?: string;
        afterMsgId?: string;
        aroundMsgId?: string;
        aroundDate?: string;
      } = {},
    ) => {
      const sp = new URLSearchParams();
      if (params.limit) sp.set('limit', String(params.limit));
      if (params.beforeSentAt) sp.set('beforeSentAt', params.beforeSentAt);
      if (params.beforeMsgId) sp.set('beforeMsgId', params.beforeMsgId);
      if (params.afterSentAt) sp.set('afterSentAt', params.afterSentAt);
      if (params.afterMsgId) sp.set('afterMsgId', params.afterMsgId);
      if (params.aroundMsgId) sp.set('aroundMsgId', params.aroundMsgId);
      if (params.aroundDate) sp.set('aroundDate', params.aroundDate);
      const qs = sp.toString();
      return request<MessagesPageDto>(`/api/chats/${chatId}/messages${qs ? `?${qs}` : ''}`);
    },
  },
  imports: {
    list: () => request<ImportJobDto[]>('/api/imports'),
    get: (id: string) => request<ImportJobDto>(`/api/imports/${id}`),
    upload: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return request<ImportJobDto>('/api/imports', {
        method: 'POST',
        body: fd,
      });
    },
  },
};
