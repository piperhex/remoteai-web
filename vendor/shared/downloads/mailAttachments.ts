import { randomUUID } from '../crypto/randomUUID';
import { mailAttachmentPath, MAIL_ATTACHMENT_LIMITS } from '../mailbox/attachments';
import { mailAttachmentFilename } from '../mailbox/attachmentName';
import type { LocatedMailMessage, MailAttachment } from '../mailbox/client';
import { displayText } from '../localization/messages';
import { managedDownloadsChanged, registerManagedDownloads } from './managedTasks';
import { downloadManager } from './manager';
import { receiveMailAttachment } from './receiveMailAttachment';
import type { DownloadTask } from './types';

export interface MailDownloadSession {
  owner: string;
  identity: string;
  isCurrent?: () => boolean;
  transfer: (path: string, signal: AbortSignal,
    consume: (response: Response, requestSignal?: AbortSignal) => Promise<void>) => Promise<void>;
}
let session: MailDownloadSession | undefined;
const inQueue = new Map<string, Promise<void>>();
const FAILED = 'client.mail.attachmentDownloadFailed';
const TOO_LARGE = 'client.mail.attachmentTooLarge';

export function bindMailDownloads(next: MailDownloadSession) {
  session = next;
  managedDownloadsChanged();
  return () => {
    if (session === next) { session = undefined; managedDownloadsChanged(); }
  };
}

async function enqueue(owner: string, ref: NonNullable<DownloadTask['mailAttachment']>, attachment: MailAttachment) {
  await downloadManager.initialize();
  if (session?.identity !== ref.identity || session.owner !== owner || session.isCurrent?.() === false) {
    throw new Error('client.mail.signIn');
  }
  const existing = downloadManager.snapshot().find(task => {
    const part = task.mailAttachment;
    return part && task.source.owner === owner && part.identity === ref.identity && part.id === ref.id
      && part.accountId === ref.accountId && part.folderId === ref.folderId && part.partId === ref.partId
      && task.status !== 'completed';
  });
  if (existing) {
    if (existing.status === 'paused' || existing.status === 'failed') await downloadManager.resume(existing.id);
    return;
  }
  const name = mailAttachmentFilename(attachment.name);
  await downloadManager.enqueueManaged({ id: randomUUID(), name, status: 'queued', createdAt: Date.now(),
    received: 0, size: attachment.size ?? 0, mimeType: attachment.contentType, message: '', mailAttachment: ref,
    source: { owner, scope: 'computer', deviceId: 'mailbox', deviceName: displayText('client.mail.title'), path: name } });
}

export function enqueueMailAttachment(identity: string, message: LocatedMailMessage, attachment: MailAttachment) {
  if (!session || session.identity !== identity) return Promise.reject(new Error('client.mail.signIn'));
  if ((attachment.size ?? 0) > MAIL_ATTACHMENT_LIMITS.downloadBytes) return Promise.reject(new Error(TOO_LARGE));
  const { accountId, folderId, id } = message;
  const ref = { identity, accountId, folderId, id, partId: attachment.id };
  const key = JSON.stringify([session.owner, ref]);
  const pending = inQueue.get(key) ?? enqueue(session.owner, ref, attachment).finally(() => inQueue.delete(key));
  inQueue.set(key, pending);
  return pending;
}

registerManagedDownloads({
  matches: task => !!task.mailAttachment,
  retryable: error => (error instanceof Error ? error.message : error) !== TOO_LARGE,
  connected: task => !!session && task.source.owner === session.owner
    && task.mailAttachment?.identity === session.identity && session.isCurrent?.() !== false,
  run: async options => {
    const ref = options.task.mailAttachment;
    const active = session;
    if (!ref || !active || active.identity !== ref.identity || active.owner !== options.task.source.owner) {
      throw new Error('client.mail.signIn');
    }
    let completed: DownloadTask | undefined;
    await active.transfer(mailAttachmentPath(ref, ref.partId), options.signal, async (response, requestSignal) => {
      completed = await receiveMailAttachment(response, { ...options, signal: requestSignal ?? options.signal });
    });
    options.signal.throwIfAborted();
    if (session !== active || !completed) throw new Error(FAILED);
    return completed;
  },
});
