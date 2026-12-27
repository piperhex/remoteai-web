import type { MessageKey } from '../localization/messages';
import { publicWebhookBase } from './address';

export interface Webhook {
  id: string;
  address?: string;
  name: string;
  enabled: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface InboxEntry {
  id: string;
  hookId: string;
  source: string;
  title: string;
  message: string;
  createdAt: string;
  handled: boolean;
  threadId?: string;
}

export interface Snapshot {
  connected: boolean;
  hooks: Webhook[];
  messages: InboxEntry[];
}

export interface IssuedKey { id: string; key: string; address?: string }
export interface Conversation { threadId: string; name: string; cwd?: string | null }
export interface ConversationPage { conversations: Conversation[]; nextCursor?: string | null }
export interface Draft { id: string; message: string; threadId?: string; cwd?: string }
export type Edit = 'enable' | 'disable' | 'delete' | 'remove' | 'resolve' | 'reopen';
export type WebhookRequest =
  | { action: 'create'; name: string }
  | { action: Edit | 'open' | 'rotate'; id: string }
  | { action: 'conversations'; search?: string; cursor?: string }
  | ({ action: 'forward' } & Draft);
export type Transport = (request?: WebhookRequest) => Promise<{ status: number; data: unknown }>;

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

export function settingsPath(deviceId: string) {
  if (!isUuid(deviceId)) throw new WebhookError('client.webhooks.choose');
  return `/api/v1/devices/${deviceId}/webhooks`;
}

export function secureServer(base: string) {
  try {
    const url = new URL(base);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    return !url.username && !url.password && !url.search && !url.hash &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && local));
  } catch { return false; }
}

export function hookAddress(base: unknown, id: string) {
  if (!isUuid(id)) throw new WebhookError('client.webhooks.secure');
  const endpoint = publicWebhookBase(base);
  return endpoint && `${endpoint}/api/v1/webhooks/${id}`;
}

export class WebhookError extends Error {
  constructor(readonly key: MessageKey) { super(key); }
}

export function failure(error: unknown): MessageKey {
  return error instanceof WebhookError ? error.key : 'client.webhooks.failed';
}

function problem(status: number, data: unknown): MessageKey {
  const code = record(data) && data.error;
  switch (code) {
    case 'unknown_outcome': case 'request_conflict': return 'client.webhooks.unknown';
    case 'invalid_request': case 'invalid_name': case 'changed': return 'client.webhooks.invalid';
    case 'too_large': return 'client.webhooks.tooLong';
    case 'computer_unavailable': return 'client.webhooks.offline';
    case 'busy': case 'rate_limited': return 'client.webhooks.busy';
    case 'limit': return 'client.webhooks.limit';
    case 'unknown_device': return 'client.webhooks.choose';
    case 'not_found': return 'client.webhooks.failed';
  }
  return status === 404 || status === 405 ? 'client.webhooks.unsupported' : 'client.webhooks.failed';
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hook(value: unknown): value is Webhook {
  return record(value) && isUuid(value.id) && typeof value.name === 'string' && typeof value.enabled === 'boolean'
    && typeof value.createdAt === 'string' && (value.lastUsedAt === null || typeof value.lastUsedAt === 'string');
}

function entry(value: unknown): value is InboxEntry {
  return record(value) && isUuid(value.id) && isUuid(value.hookId) && typeof value.title === 'string'
    && typeof value.source === 'string' && typeof value.message === 'string' && typeof value.handled === 'boolean'
    && typeof value.createdAt === 'string' && (value.threadId === undefined || typeof value.threadId === 'string');
}

function conversation(value: unknown): value is Conversation {
  return record(value) && typeof value.threadId === 'string' && /^[\w-]{1,128}$/.test(value.threadId)
    && typeof value.name === 'string' && (value.cwd == null || typeof value.cwd === 'string');
}

function invalid(): never { throw new WebhookError('client.webhooks.failed'); }

function oneTimeKey(data: Record<string, unknown>, base: string): IssuedKey {
  const { id, key, publicBaseUrl = base } = data;
  if (!isUuid(id) || typeof key !== 'string' || !/^whk_[\w-]{43}$/.test(key)) return invalid();
  return { id, key, address: hookAddress(publicBaseUrl, id) };
}

/** A transport is pinned to one account and one PC. Never persist the key in the live dashboard. */
export function webhookClient(base: string, transport: Transport) {
  const call = async (request?: WebhookRequest) => {
    if (!secureServer(base)) throw new WebhookError('client.webhooks.secure');
    const { status, data } = await transport(request).catch(() => {
      throw new WebhookError(request?.action === 'forward' ? 'client.webhooks.unknown' : 'client.webhooks.failed');
    });
    if (status < 200 || status >= 300) throw new WebhookError(problem(status, data));
    return record(data) ? data : invalid();
  };
  return {
    async snapshot(): Promise<Snapshot> {
      // Only a missing field means same-service. Explicit null disables address copying.
      const { connected, hooks, messages, publicBaseUrl = base } = await call();
      if (typeof connected !== 'boolean' || !Array.isArray(hooks) || !hooks.every(hook)
        || !Array.isArray(messages) || !messages.every(entry)) return invalid();
      return { connected, messages, hooks: hooks.map(item => ({
        ...item, address: hookAddress(publicBaseUrl, item.id),
      })) };
    },
    create: async (name: string) => oneTimeKey(await call({ action: 'create', name: name.trim() }), base),
    rotate: async (id: string) => oneTimeKey(await call({ action: 'rotate', id }), base),
    edit: async (action: Edit, id: string) => { await call({ action, id }); },
    async open(id: string) {
      const data = await call({ action: 'open', id });
      return entry(data) && data.id === id ? data : invalid();
    },
    async conversations(search: string, cursor?: string): Promise<ConversationPage> {
      const { conversations, nextCursor } = await call({ action: 'conversations', search, cursor });
      if (!Array.isArray(conversations) || !conversations.every(conversation)
        || (nextCursor != null && typeof nextCursor !== 'string')) return invalid();
      return { conversations, nextCursor };
    },
    async forward(draft: Draft) {
      if (!draft.message.trim() || (draft.threadId && draft.cwd)) throw new WebhookError('client.webhooks.invalid');
      if (new TextEncoder().encode(draft.message).length > 64_000) throw new WebhookError('client.webhooks.tooLong');
      const { status, threadId } = await call({ action: 'forward', ...draft });
      if (!['sent', 'steered'].includes(String(status)) || typeof threadId !== 'string') {
        throw new WebhookError('client.webhooks.unknown');
      }
      return threadId;
    },
  };
}
export type WebhookClient = ReturnType<typeof webhookClient>;
