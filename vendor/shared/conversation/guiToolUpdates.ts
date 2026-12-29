import { randomUUID } from '../crypto/randomUUID';
import { hasLocalBackend, invoke, isHostedWebApp } from '../platform/localBackend';
import type { WatchGuiTool } from '../remote-chat/toolUpdates';
import { listenGuiEvent } from './backendEvents';
import { observeHostedConnection } from './webEvents';

interface ToolMessage<T> { watchId: string; data?: T; unavailable?: boolean }

/** Listen before registering. A hosted subscription belongs to exactly one authenticated socket. */
export const watchLocalGuiTool: WatchGuiTool = <T>(input: Record<string, unknown>,
  receive: (value: T) => void, unavailable: () => void, disconnected?: () => void) => {
  if (!hasLocalBackend) { unavailable(); return () => {}; }
  let closed = false;
  let stopObserving: (() => void) | undefined;
  let current: { watchId: string; connectionId?: string; registration: Promise<void> } | undefined;
  const start = (connectionId?: string) => {
    if (!closed && current && !connectionId && isHostedWebApp) disconnected?.();
    current = undefined;
    if (closed || (isHostedWebApp && !connectionId)) return;
    const watchId = randomUUID();
    const registration = invoke('set_gui_tool_watch', { watchId, input, connectionId });
    current = { watchId, connectionId, registration };
    void registration.catch(() => { if (!closed && current?.watchId === watchId) unavailable(); });
  };
  const stopListening = listenGuiEvent<ToolMessage<T>>('gui-tool-updated', event => {
    if (closed || !current || event?.watchId !== current.watchId) return;
    if (event.unavailable) unavailable();
    else if ('data' in event) receive(event.data as T);
  }, {
    ready() {
      if (isHostedWebApp) stopObserving = observeHostedConnection(start);
      else start();
    },
    unavailable,
  });
  return () => {
    closed = true;
    stopObserving?.();
    stopListening();
    if (!current) return;
    const { watchId, connectionId, registration } = current;
    // A cancellation cannot arrive before its registration, including during StrictMode remounts.
    void registration.then(() => invoke('set_gui_tool_watch', { watchId, connectionId, input: null }))
      .catch(() => undefined);
  };
};
