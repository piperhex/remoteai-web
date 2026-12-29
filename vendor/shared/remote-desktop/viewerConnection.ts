import type { ChatConnection, ConnectionEvents } from '../remote-chat/client/connection';
import { GuiToolUpdates, TOOL_EVENT } from '../remote-chat/toolUpdates';
import { desktopClient } from './protocol';

/** Standalone and assisted viewers have no conversation controller to route private tool events. */
export function createDesktopViewer(
  connect: (events: ConnectionEvents) => ChatConnection,
  events: Pick<ConnectionEvents, 'ready' | 'error' | 'mode'>,
) {
  const updates = new GuiToolUpdates(body => connection.request('request', body));
  const connection = connect({
    error: events.error,
    mode: mode => {
      // A v2 path change keeps the logical session and does not emit another ready.
      if (mode === 'offline') updates.setConnected(false);
      events.mode(mode);
    },
    ready: () => { updates.setConnected(true); events.ready(); },
    event: value => {
      const event = value as { method?: unknown; params?: unknown } | undefined;
      if (event?.method === TOOL_EVENT) updates.receive(event.params);
    },
  });
  return {
    client: desktopClient(body => connection.request('request', body),
      connection.reportDiagnostic, connection.openNativeMedia, updates.watch),
    start: () => connection.start(),
    stop: () => { updates.setConnected(false); connection.stop(); },
  };
}
