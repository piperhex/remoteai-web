import { useEffect, useRef, useState } from 'react';
import type { ChatComputer } from '../../remote-chat/devices';
import type { ChatConnection, ConnectionEvents } from '../../remote-chat/client/connection';
import { createDesktopViewer } from '../viewerConnection';
import { tabletCapabilities, tabletErrorKey, type TabletCapabilities, type TabletOperations,
  type TabletSelection, type TabletStatus } from '../tablet';

export type TabletConnection = (deviceId: string, events: ConnectionEvents) => ChatConnection;
export type TabletError = ReturnType<typeof tabletErrorKey>;
type Channel = { client?: TabletOperations; issue?: TabletError };

/** Choose the first available device once. Reordering the directory or losing a
 * device must never redirect a pending connection to a different PC or tablet. */
export function useTabletDevice(devices: readonly ChatComputer[], initialId?: string) {
  const firstId = devices[0]?.deviceId;
  const [id, choose] = useState(initialId || firstId);
  useEffect(() => {
    if (!id && firstId) choose(firstId);
  }, [id, firstId]);
  return { selected: devices.find(device => device.deviceId === id), choose };
}

export function useTabletHost(id: string, connect: TabletConnection, local?: TabletOperations) {
  const [channel, set] = useState<Channel>({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (local || !id) return;
    let live = true;
    set({});
    const lost = () => { if (live) set({ issue: 'client.tabletDisplay.lost' }); };
    const timeout = setTimeout(lost, 20_000);
    let viewer: ReturnType<typeof createDesktopViewer> | undefined;
    try {
      viewer = createDesktopViewer(events => connect(id, events), {
        mode: value => { if (value === 'offline') lost(); },
        ready: () => {
          clearTimeout(timeout);
          if (live) set(viewer?.client.tablet ? { client: viewer.client.tablet }
            : { issue: 'client.tabletDisplay.unsupported' });
        },
        error: lost,
      });
      viewer.start();
    } catch { lost(); }
    return () => { live = false; clearTimeout(timeout); viewer?.stop(); };
  }, [id, connect, local, attempt]);
  return { ...(local ? { client: local } : channel), retry: () => retry(n => n + 1) };
}

export function useTabletControls(client: TabletOperations) {
  const [status, update] = useState<TabletStatus>();
  const lastFailure = useRef<string | null>(null);
  const [issue, fail] = useState<TabletError>();
  const [pending, wait] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    if (pending) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      try {
        const next = await client.overview();
        if (!live) return;
        if (!next?.state) throw new Error('unsupported');
        update(next);
        // A remote dashboard may start or end the same output while this page is open.
        // A dismissed terminal error must not reappear on every idle refresh.
        if (next.error && next.error !== lastFailure.current) fail(tabletErrorKey(next.error));
        if (next.state !== 'ended') fail(undefined);
        lastFailure.current = next.error ?? null;
        timer = setTimeout(() => void read(), next.state === 'ended' ? 6000 : 1500);
      } catch (cause) { if (live) fail(tabletErrorKey(cause)); }
    };
    void read();
    return () => { live = false; clearTimeout(timer); };
  }, [client, pending, attempt]);

  const run = async (selection?: TabletSelection) => {
    if (pending) return;
    wait(true);
    lastFailure.current = null;
    fail(undefined);
    try {
      if (selection) update(await client.connect(selection));
      else if (status?.deviceId) {
        await client.disconnect(status.deviceId);
        update({ state: 'ended' });
      }
    } catch (cause) { fail(tabletErrorKey(cause)); }
    finally {
      wait(false);
      // A fast local command can batch both pending updates. Reset the idle poll
      // even then so the connected panel starts tracking live measurements.
      retry(n => n + 1);
    }
  };
  return { status, issue, pending, run, retry: () => { fail(undefined); retry(n => n + 1); } };
}

export function useTabletModes(client: TabletOperations, deviceId?: string) {
  const [attempt, retry] = useState(0);
  const [result, set] = useState<{ deviceId: string; info?: TabletCapabilities; issue?: TabletError }>();
  useEffect(() => {
    let live = true;
    set(undefined);
    if (deviceId) {
      const timer = setTimeout(() => {
        void client.inspect(deviceId).then(tabletCapabilities).then(info => {
          if (live) set({ deviceId, info });
        }).catch(cause => {
          if (live) set({ deviceId, issue: tabletErrorKey(cause) });
        });
      }, 120);
      return () => { live = false; clearTimeout(timer); };
    }
  }, [client, deviceId, attempt]);
  return { ...(result?.deviceId === deviceId ? result : undefined), retry: () => retry(n => n + 1) };
}
