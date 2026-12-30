import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supportedCodec } from './media';
import { DEFAULT_CONFIG, needsRestart, oriented, preferences, problem, recall, save, storageKey } from './model';
import type { AndroidApp, AndroidClient, DisplayConfig, Session, Size } from './protocol';
import { appKey } from './windows/order';
import { usePort, type WindowOptions } from './windows/usePort';
import { join, MAIN, renderer, type Port } from './windows/types';

type Problem = ReturnType<typeof problem>;
export interface Target { app: AndroidApp; session?: Session; serial: string }

const orientationKey = (scope: string, target: Target) =>
  [scope, target.serial, 'orientation', target.app.package].join('/');
const inputKey = (scope: string, target: Target) =>
  [scope, target.serial, 'computer-input', target.app.package].join('/');

async function openSession(client: AndroidClient, target: Target, config: DisplayConfig, restart: boolean) {
  const { app, session, serial } = target;
  if (session && !restart) {
    const { width, height, fit } = config;
    return client.call({ action: 'resize', id: session.id, width, height, fit });
  }
  const launch = { ...config, codec: await supportedCodec() };
  if (session) return client.call({ action: 'restart', id: session.id, config: launch });
  return client.call({ action: 'open', serial, package: app.package, config: launch });
}

export function useVisiblePage() {
  const [shown, setShown] = useState(!document.hidden);
  useEffect(() => {
    const update = () => setShown(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return shown;
}

function useApps(client?: AndroidClient, serial?: string) {
  const [snapshot, setSnapshot] = useState<{ serial: string; apps: AndroidApp[]; user?: number | null }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Problem>();
  const [reload, setReload] = useState(0);
  const force = useRef(false);
  useEffect(() => {
    setError(undefined);
    if (!client || !serial) { setLoading(false); return; }
    let current = true;
    const refresh = force.current;
    force.current = false;
    setLoading(true);
    const load = async () => {
      const apps: AndroidApp[] = [];
      let user: number | null | undefined;
      for (;;) {
        const page = await client.call({ action: 'apps', serial, offset: apps.length, refresh });
        if (!current) return;
        if (!apps.length) user = page.packageUser;
        if (page.packageUser !== user) throw new Error('client.androidDisplay.unavailable');
        apps.push(...page.apps);
        if (!page.apps.length || apps.length >= page.total) break;
      }
      apps.sort((a, b) => a.name.localeCompare(b.name));
      setSnapshot({ serial, apps, user });
    };
    void load().catch(reason => {
      if (current) setError(problem(reason));
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [client, serial, reload]);
  const view = snapshot?.serial === serial ? snapshot : undefined;
  const remove = (id: string) => setSnapshot(previous => previous && previous.serial === serial
    ? { ...previous, apps: previous.apps.filter(app => app.package !== id) } : previous);
  return { apps: view?.apps ?? [], user: view?.user, loading, error, remove,
    refresh: () => { force.current = true; setReload(value => value + 1); } };
}

function usePreferences(scope: string, serial: string) {
  const key = scope + '/apps/' + serial;
  const [revision, setRevision] = useState(0);
  const stored = useMemo(() => preferences(key), [key, revision]);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === storageKey(key) || !event.key) setRevision(value => value + 1);
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [key]);
  const change = (id: string, target: 'favorites' | 'recent') => {
    const current = preferences(key);
    const list = current[target];
    const next = list.filter(item => item !== id);
    if (target === 'recent' || !list.includes(id)) next.unshift(id);
    current[target] = target === 'recent' ? next.slice(0, 48) : next;
    save(key, JSON.stringify(current));
    setRevision(value => value + 1);
  };
  const remove = (id: string) => {
    const current = preferences(key);
    save(key, JSON.stringify({
      favorites: current.favorites.filter(item => item !== id), recent: current.recent.filter(item => item !== id),
    }));
    setRevision(value => value + 1);
  };
  return { ...stored, favorite: (id: string) => change(id, 'favorites'), used: (id: string) => change(id, 'recent'),
    remove };
}

function useDisplayQueue(port?: Port) {
  const operations = useRef(Promise.resolve());
  const enqueue = useCallback((work: () => Promise<void>) => {
    operations.current = operations.current.then(work, work);
    return operations.current;
  }, []);

  // A delayed fit must finish before a manual rotation. Discard measurements taken
  // in the previous orientation if the rotation was already queued first.
  const resizeToFit = useCallback((id: string, size: Size) => enqueue(async () => {
    if (!port) return;
    const { host, layout } = port.snapshot();
    const tab = host.sessions.find(item => item.id === id);
    if (!tab?.connected || !tab.config.fit || renderer(layout, id) !== port.id) return;
    if ((tab.config.width > tab.config.height) !== (size.width > size.height)) return;
    await port.client.call({ action: 'resize', id, fit: true, ...size });
  }), [enqueue, port]);
  return { enqueue, resizeToFit };
}

export function useWorkspace(scope: string, source?: AndroidClient, options?: WindowOptions) {
  const visible = useVisiblePage();
  const { port, state } = usePort(scope, source, visible, options);
  const { host, layout, loading, failure, closing, reconnecting } = state;
  const client = port?.client;
  const id = port?.id ?? MAIN;
  const { incoming, outgoing, selected, window, preview } = join(layout, id);
  const detached = id !== MAIN;
  const [wanted, setWanted] = useState(() => recall(scope + '/device'));
  const [picked, setPicked] = useState<{ serial: string; app?: string }>();
  const [error, setError] = useState<Problem>();
  const [busy, setBusy] = useState<AndroidApp | true>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const { enqueue, resizeToFit } = useDisplayQueue(port);
  const selection = useRef(0);
  useEffect(() => () => { selection.current++; }, []);

  const tabs = useMemo(() => window?.tabs.flatMap(id => host.sessions.find(tab => tab.id === id) ?? []) ?? [],
    [window, host.sessions]);
  const current = host.sessions.find(tab => tab.id === selected);
  // Replacing the selected display must not take the launcher away from a different phone.
  const selectedApp = current && appKey(current.serial, current.app.package);
  const manual = picked && picked.app === selectedApp ? picked.serial : undefined;
  const requested = manual ?? current?.serial ?? wanted;
  const fallback = detached || current || manual ? undefined
    : host.devices.find(item => item.status === 'online') ?? host.devices[0];
  const device = host.devices.find(item => item.serial === requested) ?? fallback;
  const serial = device?.serial ?? requested;
  const active = manual && current?.serial !== manual ? undefined : current;
  const showCatalog = visible && (!detached || pickerOpen);
  const catalog = useApps(showCatalog ? client : undefined, device?.status === 'online' ? serial : undefined);
  const prefs = usePreferences(scope, serial);
  const running = useMemo(() => host.sessions.filter(tab => tab.serial === serial && tab.connected),
    [host.sessions, serial]);
  useEffect(() => {
    if (picked && picked.app !== selectedApp) setPicked(undefined);
    if (!detached && active && !incoming) {
      setWanted(active.serial);
      save(scope + '/device', active.serial);
    }
  }, [active, incoming, scope, detached, picked, selectedApp]);

  const select = (tab: Session) => {
    selection.current++;
    setPicked(undefined);
    setError(undefined);
    if (tab.serial === serial) prefs.used(tab.app.package);
    void port?.act({ kind: 'select', id: tab.id }).catch(reason => setError(problem(reason)));
  };

  const choose = (serial: string) => {
    selection.current++;
    setError(undefined);
    setWanted(serial);
    save(scope + '/device', serial);
    const next = tabs.find(tab => tab.serial === serial);
    if (next) select(next);
    else setPicked({ serial, app: selectedApp });
  };

  // Preserve later user selection when an earlier launch completes slowly.
  const run = (app: AndroidApp | true, work: (client: AndroidClient) => Promise<void>) => {
    if (!client || layout.pending) return;
    const execute = async () => {
      setError(undefined);
      setBusy(app);
      try { await work(client); }
      catch (reason) { setError(problem(reason)); port?.refresh(); }
      finally { setBusy(undefined); }
    };
    return enqueue(execute);
  };

  const configFor = (target: Target) => {
    if (target.session) return target.session.config;
    const config = oriented(DEFAULT_CONFIG, recall(orientationKey(scope, target)) === 'landscape');
    // An older host rejects unknown config fields. Never replay a local preference against it.
    if (!target.app.supportsComputerInput || recall(inputKey(scope, target)) !== '1') return config;
    return { ...config, computerInput: true };
  };

  const open = (target: Target, config?: DisplayConfig, restart = false) => {
    const { app, session } = target;
    if (session && !config && !restart) return select(session);
    const current = ++selection.current;
    const next = config ?? configFor(target);
    const restarting = restart || !!session && (!session.connected || needsRestart(session.config, next));
    void run(session && !restarting ? true : app, async client => {
      const tab = await openSession(client, target, next, restarting);
      if (config && tab.app.supportsComputerInput) {
        save(inputKey(scope, tab), tab.config.computerInput ? '1' : '0');
      }
      if (config && tab.config.width !== tab.config.height) {
        save(orientationKey(scope, tab), tab.config.width > tab.config.height ? 'landscape' : 'portrait');
      }
      if (selection.current === current) select(tab);
    });
  };

  const close = (tab: Session) => run(true, async client => { await client.call({ action: 'close', id: tab.id }); });
  const refresh = () => { setError(undefined); port?.dismiss(); port?.refresh(); catalog.refresh(); };
  const target = (app: AndroidApp, deviceSerial = serial): Target => ({
    app, serial: deviceSerial,
    session: host.sessions.find(tab => tab.serial === deviceSerial && tab.app.package === app.package),
  });
  const hostError = state.error ? problem(state.error) : undefined;
  return { visible, client, device, devices: host.devices, serial, tabs, running, active, choose, select, open, close,
    port, layout, detached, preview, incoming, outgoing, window, sessions: host.sessions, closing, failure,
    scope, target, configFor, resizeToFit, prefs, catalog, pickerOpen, setPickerOpen, reconnecting,
    adbInstall: host.adbInstall,
    busy: !!busy || !!layout.pending, opening: busy === true ? undefined : busy,
    refresh, loading: !!client && loading, error: error ?? hostError ?? catalog.error };
}

export type Workspace = ReturnType<typeof useWorkspace>;
