import { HostedEventsUnavailable, subscribeGuiEvent } from './webEvents';

interface ListenerOptions {
  ready?: () => void;
  unavailable?: () => void;
  /** Report the first failure even when policy forbids a fallback read. */
  failed?: (error: unknown) => void;
  /** Refresh state missed before a successful retry or during a hosted replay gap. */
  restored?: () => void;
}

/** After the first cursor the socket owns reconnection. A failed initial handshake
 * needs a new subscription. Only the first failure may trigger a legacy read. */
export function listenGuiEvent<T>(name: string, receive: (value: T) => void, options: ListenerOptions = {}) {
  let stopped = false;
  let unsubscribe: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let delay = 1500;
  let notified = false;
  const connect = () => {
    if (stopped) return;
    const restored = options.restored && (() => { if (!stopped) options.restored?.(); });
    void subscribeGuiEvent<T>(name, value => { if (!stopped) receive(value); }, restored).then(stop => {
      if (stopped) { stop(); return; }
      unsubscribe = stop;
      if (notified && !options.ready) restored?.();
      else options.ready?.();
    }, error => {
      if (stopped) return;
      if (!notified) options.failed?.(error);
      if (stopped || (error instanceof HostedEventsUnavailable && !error.retry)) return;
      if (error instanceof HostedEventsUnavailable) {
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30_000);
      }
      if (!notified) { notified = true; options.unavailable?.(); }
    });
  };
  connect();
  return () => { stopped = true; clearTimeout(retry); unsubscribe?.(); };
}

export function subscribeHostedBackendEvent<T>(
  name: string, receive: (payload: T) => void | Promise<void>,
): () => void {
  let stopped = false;
  const stop = listenGuiEvent<T>(name, payload => {
    // Consumers own their error feedback. A failed refresh must not break delivery to other views.
    void Promise.resolve().then(() => { if (!stopped) return receive(payload); }).catch(() => undefined);
  });
  return () => { stopped = true; stop(); };
}

/** State invalidations must refresh once after a replay gap, even if the original event was evicted. */
export function subscribeHostedInvalidation(name: string, refresh: () => void | Promise<void>): () => void {
  let stopped = false;
  const invalidate = () => {
    void Promise.resolve().then(() => { if (!stopped) return refresh(); }).catch(() => undefined);
  };
  const stop = listenGuiEvent(name, invalidate, { restored: invalidate });
  return () => { stopped = true; stop(); };
}
