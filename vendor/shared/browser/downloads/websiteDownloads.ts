import { randomUUID } from '../../crypto/randomUUID';
import { downloadManager } from '../../downloads/manager';
import { registerManagedDownloads } from '../../downloads/managedTasks';
import { resetDownload, storeChunk } from '../../downloads/storage';
import type { DownloadTask } from '../../downloads/types';
import { latestInstallerUrl, isInstallerUrl, type InstallerArch } from '../../downloads/chatGptInstaller';
import { requestInstallerPrompt } from '../../downloads/installerPrompts';
import { openInstallerTransfer } from './installerTransfer';
import { checkWebsiteConnection, receiveWebsiteData, WebsiteConnectionError } from './websiteConnection';

const FAILURE = 'client.downloads.browser.failed';
const BLOCK_BYTES = 1024 * 1024;
const INSTALLER_CHECKPOINT_MS = 1_000;
const GENERATED_FILE = 'generated:';
const pageFiles = new Map<string, Promise<Blob>>();

export async function enqueueWebsiteDownload(owner: string, url: URL, filename: string) {
  if (!/^(?:https?|blob|data):$/.test(url.protocol)
    || (url.protocol !== 'data:' && url.origin !== window.location.origin) || url.username || url.password) {
    throw new Error(FAILURE);
  }
  return enqueueFile(owner, url, filename);
}

const installerFlights = new Map<string, Promise<string>>();
export async function enqueueChatGptInstaller(owner: string, arch: InstallerArch, version?: string) {
  const url = await latestInstallerUrl(arch, version);
  const key = JSON.stringify([owner, url]);
  const flight = installerFlights.get(key);
  if (flight) return flight;
  const queued = queueInstaller(owner, url).finally(() => installerFlights.delete(key));
  installerFlights.set(key, queued);
  return queued;
}

async function queueInstaller(owner: string, url: string) {
  await downloadManager.initialize();
  const existing = downloadManager.snapshot().find(task => task.source.owner === owner && task.website === url);
  const id = existing?.id ?? await enqueueFile(owner, new URL(url), '');
  if (existing?.status === 'paused' || existing?.status === 'failed') await downloadManager.resume(id);
  requestInstallerPrompt(id, new Set(downloadManager.snapshot().map(task => task.id)));
  return id;
}

async function enqueueFile(owner: string, url: URL, filename: string) {
  const generated = url.protocol === 'blob:' || url.protocol === 'data:';
  const candidate = (filename || (generated ? '' : url.pathname.split('/').pop()) || '').trim();
  const name = candidate.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 150).replace(/^\.+$/, '') || 'download';
  url.hash = '';
  const task: DownloadTask = { id: randomUUID(), name,
    source: { owner, deviceId: 'browser', deviceName: generated ? location.host : url.host,
      scope: 'computer', path: name },
    website: generated ? GENERATED_FILE : url.href,
    status: 'queued', received: 0, size: 0, createdAt: Date.now(), message: '' };
  if (generated) {
    // Capture the object URL before the webpage's event handler returns and revokes it.
    const file = fetch(url).then(response => {
      if (!response.ok) throw new Error(FAILURE);
      return response.blob();
    });
    void file.catch(() => {}); // The task consumes the rejection when it starts.
    pageFiles.set(task.id, file);
  }
  try { return await downloadManager.enqueueManaged(task); }
  catch (error) { pageFiles.delete(task.id); throw error; }
}

async function websiteResponse(task: DownloadTask, signal: AbortSignal) {
  if (!task.website) throw new Error(FAILURE);
  const url = task.website;
  if (url !== GENERATED_FILE) {
    const response = await receiveWebsiteData(signal, () =>
      fetch(url, { mode: 'same-origin', credentials: 'same-origin', signal }));
    await checkWebsiteConnection(response);
    return response;
  }
  const blob = await pageFiles.get(task.id);
  if (!blob) throw new Error('client.downloads.browser.unavailable');
  signal.throwIfAborted();
  return new Response(blob, { headers: { 'Content-Length': String(blob.size), 'Content-Type': blob.type } });
}

async function downloadWebsiteFile({ task, signal, update }: {
  task: DownloadTask; signal: AbortSignal; update: (value: DownloadTask) => void;
}): Promise<DownloadTask> {
  const installer = task.website && isInstallerUrl(task.website)
    ? await openInstallerTransfer(task, task.website, signal) : undefined;
  const response = installer?.response ?? await websiteResponse(task, signal);
  if (!response.ok || (!installer && response.status === 206)) throw new Error(FAILURE);
  const offset = installer?.offset ?? 0;
  const length = response.headers.has('content-encoding') ? 0 : Number(response.headers.get('content-length')) || 0;
  const size = offset ? task.size : length;
  const mimeType = response.headers.get('content-type')?.split(';')[0];
  let current = { ...task, status: 'downloading' as const, received: offset, size, mimeType, message: '' };
  const reader = response.body?.getReader();
  let parts: BlobPart[] = [], bytes = 0;
  let lastCheckpoint = performance.now();
  const flush = async () => {
    if (!bytes) return;
    const next = { ...current, received: current.received + bytes };
    if (size && next.received > size) throw new Error(FAILURE);
    await storeChunk(next, current.received, new Blob(parts));
    current = next;
    lastCheckpoint = performance.now();
    parts = []; bytes = 0;
    update(current);
  };
  try {
    if (!offset) await resetDownload(current);
    update(current);
    if (!reader) return { ...current, status: 'ready', size: 0, completedAt: Date.now() };
    for (;;) {
      signal.throwIfAborted();
      const { value, done } = await (installer ? installer.read(reader) : receiveWebsiteData(signal, () => reader.read()));
      if (done) break;
      parts.push(value.slice()); bytes += value.byteLength;
      if (bytes >= BLOCK_BYTES || (installer && performance.now() - lastCheckpoint >= INSTALLER_CHECKPOINT_MS)) {
        await flush();
      }
    }
    await flush();
    if ((installer && !current.received) || (size && current.received !== size)) throw new WebsiteConnectionError();
    pageFiles.delete(task.id);
    return { ...current, status: 'ready', size: current.received, completedAt: Date.now() };
  } finally {
    await reader?.cancel().catch(() => {});
    reader?.releaseLock();
  }
}

registerManagedDownloads({ matches: task => Boolean(task.website),
  connected: task => task.website !== GENERATED_FILE || pageFiles.has(task.id),
  run: downloadWebsiteFile, retryable: error => error instanceof WebsiteConnectionError,
  remove: async task => { pageFiles.delete(task.id); } });
