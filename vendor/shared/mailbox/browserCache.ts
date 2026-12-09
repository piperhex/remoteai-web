import type { MailboxCacheStorage } from './cache';
import { requestValue, useMailRecords } from './browserCacheRecords';

interface Owner { id: string; key: CryptoKey; detailEpoch: number }
interface Ciphertext { iv: ArrayBuffer; bytes: ArrayBuffer; revision: number }
const sessions = new Map<string, BrowserMailboxCache>();
const removals = new Map<string, Promise<void>>();
const encoder = new TextEncoder();
const MAX_CONCURRENT_RETRIES = 8;

export function mailboxCacheScope(baseUrl?: string | null, userId?: string | null) {
  if (!baseUrl || !userId) return '';
  return JSON.stringify([baseUrl.trim().replace(/\/+$/, ''), userId]);
}

function getOwner(store: IDBObjectStore, scope: string): Promise<Owner | undefined> {
  return requestValue(store.get([scope, 'owner']));
}

class BrowserMailboxCache implements MailboxCacheStorage {
  private owner?: Promise<Owner | undefined>;
  constructor(private scope: string) {}
  private active() { return sessions.get(this.scope) === this; }

  private async openOwner() {
    await removals.get(this.scope);
    if (!this.active()) return;
    const existing = await useMailRecords('readonly', store => getOwner(store, this.scope));
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return useMailRecords('readwrite', async store => {
      const competing = await getOwner(store, this.scope);
      if (!this.active() || competing) return competing;
      const owner: Owner = { key, id: crypto.randomUUID(), detailEpoch: 0 };
      await requestValue(store.put(owner, [this.scope, 'owner']));
      return owner;
    });
  }

  private async load(key: string[]) {
    this.owner ??= this.openOwner().catch(error => { this.owner = undefined; throw error; });
    const session = await this.owner;
    if (!session || !this.active()) return;
    return useMailRecords('readonly', async store => {
      const owner = await getOwner(store, this.scope);
      if (owner?.id !== session.id) return;
      const record: Ciphertext | undefined = await requestValue(store.get(key));
      return { owner, record };
    });
  }

  private async decrypt(key: string[], owner: Owner, record?: Ciphertext) {
    if (!record) return null;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv,
      additionalData: encoder.encode(JSON.stringify(key)) }, owner.key, record.bytes);
    try { return this.active() ? new TextDecoder().decode(plain) : null; }
    finally { new Uint8Array(plain).fill(0); }
  }

  private async encrypt(key: string[], owner: Owner, value: string, revision: number): Promise<Ciphertext> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = encoder.encode(value);
    try {
      const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
        additionalData: encoder.encode(JSON.stringify(key)) }, owner.key, plain);
      return { iv: iv.buffer, bytes, revision };
    } finally { plain.fill(0); }
  }

  private async save(key: string[], owner: Owner, encrypted: Ciphertext) {
    return useMailRecords('readwrite', async store => {
      const live = await getOwner(store, this.scope);
      if (!this.active() || owner.id !== live?.id) return 'retired';
      if (key[1] === 'detail' && owner.detailEpoch !== live.detailEpoch) return 'retired';
      const current: Ciphertext | undefined = await requestValue(store.get(key));
      if ((current?.revision ?? 0) + 1 !== encrypted.revision) return 'conflict';
      await requestValue(store.put(encrypted, key));
      return 'saved';
    });
  }

  private async readKey(key: string[]) {
    const data = await this.load(key);
    return data ? this.decrypt(key, data.owner, data.record) : null;
  }

  private async change(key: string[], value: string | ((previous: string | null) => string)) {
    for (let attempt = 0; attempt < MAX_CONCURRENT_RETRIES; attempt++) {
      const data = await this.load(key);
      if (!data) return;
      const next = typeof value === 'string' ? value :
        value(await this.decrypt(key, data.owner, data.record).catch(() => null));
      const encrypted = await this.encrypt(key, data.owner, next, (data.record?.revision ?? 0) + 1);
      if (await this.save(key, data.owner, encrypted) !== 'conflict') return;
    }
    throw new Error('mail-cache-contention');
  }

  read = () => this.readKey([this.scope, 'lists']);
  write = (value: string) => this.change([this.scope, 'lists'], value);
  update = (change: (current: string | null) => string) => this.change([this.scope, 'lists'], change);
  readDetail = (id: string) => this.readKey([this.scope, 'detail', id]);
  writeDetail = (id: string, value: string) => this.change([this.scope, 'detail', id], value);

  clearDetails = async (prefix: string) => {
    const session = await (this.owner ??= this.openOwner());
    if (!session) return;
    await useMailRecords('readwrite', async store => {
      const owner = await getOwner(store, this.scope);
      if (!this.active() || owner?.id !== session.id) return;
      const range = IDBKeyRange.bound([this.scope, 'detail', prefix], [this.scope, 'detail', prefix + '\uffff']);
      await requestValue(store.delete(range));
      await requestValue(store.put({ ...owner, detailEpoch: owner.detailEpoch + 1 }, [this.scope, 'owner']));
    });
  };
}

export function browserMailboxCache(scope: string): MailboxCacheStorage | undefined {
  if (!scope || !globalThis.indexedDB || !globalThis.crypto?.subtle) return;
  const storage = sessions.get(scope) ?? new BrowserMailboxCache(scope);
  sessions.set(scope, storage);
  return storage;
}

export function clearBrowserMailboxCache(scope: string): Promise<void> {
  sessions.delete(scope);
  if (!scope || !globalThis.indexedDB) return Promise.resolve();
  const pending = removals.get(scope);
  if (pending) return pending;
  const clearing = useMailRecords('readwrite', async store => {
    // Compound keys for this identity sort between [scope] and [scope, []].
    await requestValue(store.delete(IDBKeyRange.bound([scope], [scope, []])));
  }).catch(() => undefined).finally(() => { removals.delete(scope); });
  removals.set(scope, clearing);
  return clearing;
}
