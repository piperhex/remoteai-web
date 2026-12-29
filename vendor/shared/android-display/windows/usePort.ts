import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { AndroidClient } from '../protocol';
import { BrowserDriver } from './browser';
import { WorkspaceHub } from './hub';
import { initialSnapshot, type Driver, type Port } from './types';

const hosts = new Map<string, WorkspaceHub>();
const none = initialSnapshot();
const idle = () => none;
const subscribe = () => () => undefined;

export interface WindowOptions {
  guest?: Port;
  /** The local workspace outlives cloud sign-in. Preferences still follow the account. */
  group?: string;
  driver?: () => Driver;
  openMain?: () => void;
  promptShown?: (ticket: string) => void;
}

export function usePort(scope: string, client: AndroidClient | undefined, visible: boolean, options?: WindowOptions) {
  const { guest, driver, openMain, group = scope } = options ?? {};
  const available = !!client;
  const hub = useMemo(() => {
    if (guest || !client) return;
    return hosts.get(group) ?? new WorkspaceHub(scope, client,
      driver?.() ?? new BrowserDriver(location.pathname, () => undefined));
  }, [guest, group, available]);
  const port = guest ?? hub;
  const state = useSyncExternalStore(port?.subscribe ?? subscribe, port?.snapshot ?? idle);
  useEffect(() => {
    if (!hub || !client) return;
    hub.setSource(client);
    if (openMain) hub.driver.openMain = openMain;
    hosts.set(group, hub);
    hub.start(() => { if (hosts.get(group) === hub) hosts.delete(group); }, scope);
  }, [group, scope, hub, client, openMain]);
  useEffect(() => {
    if (!port || !visible) return;
    port.visible(true);
    return () => port.visible(false);
  }, [port, visible]);
  return { port, state };
}
