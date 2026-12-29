import type { BrowserClient, BrowserReply } from './automation';

export type BrowserView =
  | { kind: 'page' | 'status'; threadId: string; tabId: string }
  | { kind: 'actions'; tabId: string }
  | { kind: 'capture' | 'measure'; session: string };

/** Only a mounted, visible viewer can receive frames. Older hosts get a single read. */
export function observeBrowserView(client: Pick<BrowserClient, 'watch'>, view: BrowserView,
  read: () => Promise<BrowserReply>, receive: (reply: BrowserReply) => void, failed: (error: unknown) => void) {
  let stopped = false;
  let revision = 0;
  let stop: (() => void) | undefined;
  const update = () => {
    stop?.();
    stop = undefined;
    const id = ++revision;
    if (stopped || document.hidden) return;
    let pushed = false;
    const fallback = () => {
      if (stopped || id !== revision) return;
      pushed = false;
      void read().then(reply => {
        if (!stopped && id === revision && !pushed) receive(reply);
      }).catch(error => {
        if (!stopped && id === revision && !pushed) failed(error);
      });
    };
    if (!client.watch) { fallback(); return; }
    stop = client.watch<BrowserReply>({ operation: 'browserView', view }, reply => {
      if (stopped || id !== revision) return;
      pushed = true;
      receive(reply);
    }, fallback);
  };
  document.addEventListener('visibilitychange', update);
  update();
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', update);
    stop?.();
  };
}
