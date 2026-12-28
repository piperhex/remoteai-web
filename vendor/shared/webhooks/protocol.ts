import type { MessageKey } from '../localization/messages';
import { publicWebhookBase } from './address';
import { pendingStore } from './pending';

export interface Webhook {
  id: string;
  deviceId: string;
  defaultCwd?: string;
  address?: string;
  name: string;
  enabled: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface InboxEntry {
  id: string;
  deviceId: string;
  hookId: string;
  source: string;
  title: string;
  message: string;
  createdAt: string;
  handled: boolean;
  threadId?: string;
}

export interface Computer {
  deviceId: string;
  name: string;
  connected: boolean;
  projects: boolean;
}

export interface Snapshot {
  computers: Computer[];
  hooks: Webhook[];
  messages: InboxEntry[];
}

export interface Project { name: string; cwd: string }
export interface Destination { deviceId: string; cwd?: string }
export interface NewHook extends Destination { name: string }
export interface IssuedKey { id: string; key: string; address?: string }
export interface Conversation { threadId: string; name: string; cwd?: string | null }
export interface ConversationPage { conversations: Conversation[]; nextCursor?: string | null }
export interface Draft { id: string; message: string; threadId?: string; cwd?: string }
export type Edit = 'enable' | 'disable' | 'delete' | 'remove' | 'resolve' | 'reopen';
export type WebhookRequest =
  | ({ action: 'create' } & NewHook)
  | { action: 'pending' }
  | { action: 'older'; id: string }
  | { action: 'projects'; deviceId: string; search?: string; cursor?: string }
  | { action: 'setProject'; id: string; cwd: string }
  | { action: Edit | 'open' | 'rotate'; id: string }
  | { action: 'conversations'; id: string; search?: string; cursor?: string }
  | ({ action: 'forward' } & Draft);
export type Transport = (request?: WebhookRequest) => Promise<{ status: number; data: unknown }>;

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

export const settingsPath = '/api/v1/account/webhooks';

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
    case 'project_mismatch': return 'client.webhooks.projectMismatch';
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
  return record(value) && isUuid(value.id) && isUuid(value.deviceId)
    && (value.defaultCwd === undefined || typeof value.defaultCwd === 'string')
    && typeof value.name === 'string' && typeof value.enabled === 'boolean'
    && typeof value.createdAt === 'string' && (value.lastUsedAt === null || typeof value.lastUsedAt === 'string');
}

function entry(value: unknown): value is InboxEntry {
  return record(value) && isUuid(value.id) && isUuid(value.deviceId) && isUuid(value.hookId)
    && typeof value.title === 'string'
    && typeof value.source === 'string' && typeof value.message === 'string' && typeof value.handled === 'boolean'
    && typeof value.createdAt === 'string' && (value.threadId === undefined || typeof value.threadId === 'string');
}

function computer(value: unknown): value is Computer {
  return record(value) && isUuid(value.deviceId) && typeof value.name === 'string'
    && typeof value.connected === 'boolean' && typeof value.projects === 'boolean';
}

function project(value: unknown): value is Project {
  return record(value) && typeof value.name === 'string' && typeof value.cwd === 'string'
    && value.cwd.trim().length > 0 && value.cwd.length <= 16384;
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

/** Keep keys out of the account snapshot. Use a computer only to resolve a project or start a new integration. */
export function webhookClient(base: string, transport: Transport) {
  const call = async (request?: WebhookRequest) => {
    if (!secureServer(base)) throw new WebhookError('client.webhooks.secure');
    const { status, data } = await transport(request).catch(() => {
      throw new WebhookError(request?.action === 'forward' ? 'client.webhooks.unknown' : 'client.webhooks.failed');
    });
    if (status < 200 || status >= 300) throw new WebhookError(problem(status, data));
    return record(data) ? data : invalid();
  };
  const pending = pendingStore(async () => {
    const { pending: count } = await call({ action: 'pending' });
    return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : invalid();
  });
  return {
    pending,
    async snapshot(): Promise<Snapshot> {
      const updateCount = pending.begin();
      // Only a missing field means same-service. Explicit null disables address copying.
      let page = await call();
      const { computers, hooks, publicBaseUrl = base } = page;
      if (!Array.isArray(computers) || !computers.every(computer)
        || !Array.isArray(hooks) || !hooks.every(hook)) return invalid();
      const messages: InboxEntry[] = [];
      const cursors = new Set<string>();
      while (true) {
        if (!Array.isArray(page.messages) || !page.messages.every(entry)) return invalid();
        messages.push(...page.messages);
        const id = page.nextCursor;
        if (id == null) break;
        if (!isUuid(id) || cursors.has(id) || messages.at(-1)?.id !== id) return invalid();
        cursors.add(id);
        page = await call({ action: 'older', id });
      }
      updateCount(messages.filter(item => !item.handled).length);
      const integrations = hooks.map(({ id, deviceId, name, enabled, createdAt, lastUsedAt, defaultCwd }) => ({
        id, deviceId, name, enabled, createdAt, lastUsedAt, defaultCwd, address: hookAddress(publicBaseUrl, id),
      }));
      return { computers, messages, hooks: integrations };
    },
    async create(input: NewHook) {
      if (!isUuid(input.deviceId)) throw new WebhookError('client.webhooks.choose');
      return oneTimeKey(await call({ action: 'create', ...input, name: input.name.trim() }), base);
    },
    async projects(deviceId: string, search: string, cursor?: string) {
      if (!isUuid(deviceId)) throw new WebhookError('client.webhooks.choose');
      const { projects, nextCursor } = await call({ action: 'projects', deviceId, search, cursor });
      if (!Array.isArray(projects) || !projects.every(project)
        || (nextCursor != null && typeof nextCursor !== 'string')) return invalid();
      return { projects, nextCursor };
    },
    async setProject(id: string, cwd: string) {
      const data = await call({ action: 'setProject', id, cwd });
      if (data.id !== id || data.defaultCwd !== cwd) return invalid();
    },
    rotate: async (id: string) => oneTimeKey(await call({ action: 'rotate', id }), base),
    edit: async (action: Edit, id: string) => { await call({ action, id }); },
    async open(id: string) {
      const data = await call({ action: 'open', id });
      return entry(data) && data.id === id ? data : invalid();
    },
    async conversations(id: string, search: string, cursor?: string): Promise<ConversationPage> {
      const { conversations, nextCursor } = await call({ action: 'conversations', id, search, cursor });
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
