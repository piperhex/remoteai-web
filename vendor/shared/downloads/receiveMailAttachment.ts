import { MAIL_ATTACHMENT_LIMITS } from '../mailbox/attachments';
import { resetDownload, storeChunk } from './storage';
import type { ManagedDownloadHandler } from './managedTasks';
import type { DownloadTask } from './types';

type Transfer = Parameters<ManagedDownloadHandler['run']>[0];
const BLOCK_BYTES = 256 * 1024;
const FAILED = 'client.mail.attachmentDownloadFailed';
const TOO_LARGE = 'client.mail.attachmentTooLarge';

function responseSize(response: Response) {
  if (response.status === 413) throw new Error(TOO_LARGE);
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (response.status !== 200 || type !== 'application/octet-stream' || response.headers.has('content-range')) {
    throw new Error(FAILED);
  }
  const length = response.headers.has('content-encoding') ? null : response.headers.get('content-length');
  if (length === null) return;
  const size = Number(length);
  if (!/^\d+$/.test(length) || !Number.isSafeInteger(size)) throw new Error(FAILED);
  if (size > MAIL_ATTACHMENT_LIMITS.downloadBytes) throw new Error(TOO_LARGE);
  return size;
}

function blockWriter(task: DownloadTask, { signal, update }: Transfer, expected?: number) {
  const block = new Uint8Array(BLOCK_BYTES);
  let used = 0;
  async function flush() {
    if (!used) return;
    signal.throwIfAborted();
    const offset = task.received;
    const data = new Blob([block.subarray(0, used)]);
    const next = { ...task, received: offset + used };
    await storeChunk(next, offset, data);
    task.received = next.received;
    used = 0;
    update(next);
  }
  async function append(chunk: Uint8Array) {
    const end = task.received + used + chunk.length;
    if (end > MAIL_ATTACHMENT_LIMITS.downloadBytes) throw new Error(TOO_LARGE);
    if (expected !== undefined && end > expected) throw new Error(FAILED);
    for (let offset = 0; offset < chunk.length;) {
      signal.throwIfAborted();
      const count = Math.min(block.length - used, chunk.length - offset);
      block.set(chunk.subarray(offset, offset + count), used);
      offset += count;
      used += count;
      if (used === block.length) await flush();
    }
  }
  return { append, flush };
}

export async function receiveMailAttachment(response: Response, options: Transfer): Promise<DownloadTask> {
  const reader = response.body?.getReader();
  try {
    const expected = responseSize(response);
    const task = { ...options.task, status: 'downloading' as const, received: 0, size: expected ?? 0, message: '' };
    options.signal.throwIfAborted();
    await resetDownload(task);
    options.update({ ...task });
    const writer = blockWriter(task, options, expected);
    while (reader) {
      options.signal.throwIfAborted();
      const chunk = await reader.read();
      if (chunk.done) break;
      await writer.append(chunk.value);
    }
    await writer.flush();
    options.signal.throwIfAborted();
    if (expected !== undefined && task.received !== expected) throw new Error(FAILED);
    return { ...task, status: 'ready', size: task.received, completedAt: Date.now() };
  } finally {
    await reader?.cancel().catch(() => undefined);
    reader?.releaseLock();
  }
}
