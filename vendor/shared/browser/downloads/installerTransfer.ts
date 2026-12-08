import type { DownloadTask } from '../../downloads/types';

const IDLE_TIMEOUT_MS = 60_000;
const FAILURE = 'client.downloads.browser.failed';
export class InstallerConnectionError extends Error {}

function matchesRemainder(response: Response, offset: number, size: number) {
  // The CDN exposes Content-Length to browsers, but not always Content-Range.
  const range = response.headers.get('content-range');
  const length = response.headers.get('content-length');
  return !response.headers.has('content-encoding')
    && (range === null || range === `bytes ${offset}-${size - 1}/${size}`)
    && (length === null ? range !== null : Number(length) === size - offset);
}

export async function openInstallerTransfer(task: DownloadTask, url: string, signal: AbortSignal) {
  const controller = new AbortController();
  const requestSignal = AbortSignal.any([signal, controller.signal]);
  async function receive<T>(operation: () => Promise<T>): Promise<T> {
    const timer = setTimeout(() => controller.abort(), IDLE_TIMEOUT_MS);
    try { return await operation(); }
    catch (error) {
      signal.throwIfAborted();
      throw new InstallerConnectionError(FAILURE, { cause: error });
    } finally { clearTimeout(timer); }
  }
  const request = (offset: number) => receive(() => fetch(url, {
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: requestSignal,
    headers: offset ? { Range: `bytes=${offset}-` } : undefined,
  }));
  // Old unversioned URLs may refer to different bytes after a release.
  let offset = new URL(url).pathname.includes('/releases/') && task.received > 0 && task.received < task.size
    ? task.received : 0;
  let response = await request(offset);
  const invalidRange = response.status === 206 && !matchesRemainder(response, offset, task.size);
  if (offset && (response.status === 416 || invalidRange)) {
    await response.body?.cancel();
    response = await request(0);
    offset = 0;
  }
  if (response.status === 408 || response.status === 429 || response.status >= 500) {
    await response.body?.cancel();
    throw new InstallerConnectionError(FAILURE);
  }
  const validStatus = response.status === 200 || (offset > 0 && response.status === 206);
  if (!validStatus || !response.body) {
    await response.body?.cancel();
    throw new Error(FAILURE);
  }
  return { response, offset: response.status === 206 ? offset : 0,
    read: (reader: ReadableStreamDefaultReader<Uint8Array>) => receive(() => reader.read()) };
}
