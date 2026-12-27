import { fromByteArray } from 'base64-js';
import { problem } from './model';
import type { AndroidClient, AndroidDevice } from './protocol';

// The host accepts one 256 KiB base64 payload per call. Never materialize the entire APK.
export const APK_CHUNK_BYTES = 192 * 1024;
const MAX_APK_BYTES = 2 * 1024 ** 3;
export interface PackageTarget { client: AndroidClient; device: AndroidDevice; user: number }
export interface ImportRequest extends PackageTarget { file: File }
interface Transfer extends ImportRequest {
  signal: AbortSignal;
  progress: (percent: number) => void;
}

export function apkIssue(file: File) {
  if (!/\.apk$/i.test(file.name) || file.size < 4) return 'invalidApk';
  if (file.size > MAX_APK_BYTES) return 'apkTooLarge';
}

async function sendChunks(request: Transfer, upload: string) {
  const { file, signal, client, progress } = request;
  for (let offset = 0; offset < file.size; offset += APK_CHUNK_BYTES) {
    signal.throwIfAborted();
    const chunk = await file.slice(offset, offset + APK_CHUNK_BYTES).arrayBuffer();
    signal.throwIfAborted();
    await client.call({ action: 'writeInstall', upload, offset, data: fromByteArray(new Uint8Array(chunk)) });
    signal.throwIfAborted();
    progress(Math.floor((offset + chunk.byteLength) * 100 / file.size));
  }
}

/** Only a complete, explicitly finalized transfer can change the phone. */
export async function installApk(request: Transfer) {
  const { client, device, user, file, signal } = request;
  const issue = apkIssue(file);
  if (issue) throw new Error('client.androidDisplay.' + issue);
  signal.throwIfAborted();
  let upload: string | undefined;
  let installing = false;
  const cancel = () => {
    if (!upload || installing) return;
    const id = upload;
    upload = undefined;
    // Don't wait for a slow chunk acknowledgement. The host also expires abandoned transfers.
    void client.call({ action: 'cancelInstall', upload: id }).catch(() => undefined);
  };
  try {
    ({ upload } = await client.call({ action: 'beginInstall', serial: device.serial, user, size: file.size }));
    if (!upload) throw new Error('client.androidDisplay.transferFailed');
    signal.addEventListener('abort', cancel, { once: true });
    await sendChunks(request, upload);
    signal.throwIfAborted();
    installing = true;
    await client.call({ action: 'finishInstall', upload });
  } catch (error) {
    cancel();
    throw new Error('client.androidDisplay.' + problem(error, installing ? 'packageUnknown' : 'transferFailed'));
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
