import { randomUUID } from '../../crypto/randomUUID';
import type { FileClient } from '../fileDownload';
import type { FileTarget } from '../files';
import type { GuiToolsClient } from '../guiTools';
import type { PreviewLoadOptions } from '../previewProgress';
import { projectKey, projectLocation, projectRelative, PROJECT_PREFIX, PROJECT_UNAVAILABLE } from '../projectComputer';

/** CLI history is owned by the agent. A project computer cannot use the agent's thread ID to resolve relative links. */
export function projectDocuments(key: string, tools: GuiToolsClient) {
  const location = projectLocation(key);
  const path = (value: string) => {
    if (!location || !value) throw new Error(PROJECT_UNAVAILABLE);
    const { deviceId, cwd } = location;
    const root = cwd.replace(/[/\\]$/u, '');
    const absolute = /^(?:[a-z]:|[/\\])/iu.test(value);
    const qualified = value.startsWith(PROJECT_PREFIX) ? value : projectKey(deviceId,
      absolute ? value : root + '/' + value.replace(/^\.[/\\]/u, ''));
    const relative = projectRelative(location, qualified);
    return relative ? root + '/' + relative : cwd;
  };
  const target = (input: FileTarget) => ({ ...input, path: path(input.path), threadId: null });
  const files: GuiToolsClient['files'] = {
    ...tools.files,
    perform: async (input, action) => tools.files.perform(target(input), action),
    open: async input => tools.files.open(target(input)),
  };
  const cwd = location?.cwd ?? '';
  const browser = tools.projectBrowser;
  const transfer = browser.transfer;
  const transfers = new Map<string, string>();
  const client: FileClient = {
    open: async (_, source, options) => {
      if (!transfer) throw new Error(PROJECT_UNAVAILABLE);
      const transferId = randomUUID();
      const opened = await transfer.open({ scope: 'project', transferId, cwd, path: path(source),
        ...(options?.preview === 'pdf' && { filePreview: 'pdf' }) });
      transfers.set(opened.id, transferId);
      return opened;
    },
    read: async input => {
      const threadId = transfers.get(input.id);
      if (!transfer || !threadId) throw new Error(PROJECT_UNAVAILABLE);
      return transfer.read({ ...input, threadId });
    },
    close: async (_, id) => {
      const threadId = transfers.get(id);
      transfers.delete(id);
      if (threadId) await transfer?.close(threadId, id);
    },
  };
  const load = async (_: string, source: string, options?: PreviewLoadOptions) => {
    const doc = await browser.read({ cwd, path: path(source) }, options?.signal);
    if (doc.window) {
      await browser.release?.({ cwd, path: doc.path, window: { token: doc.window.token } });
      throw new Error('client.filePreview.unavailable');
    }
    if (typeof doc.text !== 'string') throw new Error('client.filePreview.unavailable');
    return { path: doc.path, text: doc.text, size: doc.size };
  };
  return { cwd, deviceId: location?.deviceId, files, path, browser, client, load };
}

export type ProjectDocuments = ReturnType<typeof projectDocuments>;
