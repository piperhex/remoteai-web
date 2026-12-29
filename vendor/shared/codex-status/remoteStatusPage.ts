import { observeBrowserView } from '../browser/viewUpdates';
import type { BrowserClient, BrowserCommand, BrowserReply } from '../browser/automation';

/** A temporary host-side browser tab avoids third-party iframe restrictions in web clients. */
export function remoteStatusPage(client: BrowserClient, id: string, url: string) {
  const threadId = `codex-status-${id}`;
  let closed = false;
  let tail: Promise<unknown> = Promise.resolve();
  const opened = client.request({ threadId, command: { action: 'open', url, requestId: id } });
  const request = async (command: BrowserCommand) => {
    const reply = await opened;
    if (!reply.tab) throw new Error('market.browserFailed');
    return client.request({ threadId, tabId: reply.tab.id, command });
  };
  const command = (value: BrowserCommand) => {
    const next = tail.then(() => closed ? undefined : request(value));
    // Keep later commands usable after a navigation or screenshot failure.
    tail = next.catch(() => {});
    return next;
  };
  const read = async () => {
    const snapshot = await command({ action: 'snapshot' });
    const screenshot = await command({ action: 'screenshot' });
    return { ...snapshot?.result, ...screenshot?.result };
  };
  let stop: (() => void) | undefined;
  return {
    command, read,
    observe(receive: (result: NonNullable<BrowserReply['result']>) => void, failed: () => void) {
      stop?.();
      let disposed = false;
      let detach: (() => void) | undefined;
      void opened.then(({ tab }) => {
        if (closed || disposed) return;
        if (!tab) { failed(); return; }
        detach = observeBrowserView(client, { kind: 'status', threadId, tabId: tab.id },
          async () => ({ result: await read() }), reply => receive(reply.result ?? {}), failed);
      }).catch(() => { if (!closed && !disposed) failed(); });
      return stop = () => { disposed = true; detach?.(); };
    },
    close() {
      stop?.();
      closed = true;
      return tail.then(() => request({ action: 'close' }));
    },
  };
}
