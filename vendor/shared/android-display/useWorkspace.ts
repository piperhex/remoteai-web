import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supportedCodec } from './media';
import { DEFAULT_CONFIG, needsRestart, preferences, problem, recall, save, selectedAfterClose } from './model';
import type { AndroidApp, AndroidClient, DisplayConfig, HostState, Session } from './protocol';

const EMPTY: HostState = { devices: [], sessions: [] };
const INTERVAL = 5000;
type Problem = ReturnType<typeof problem>;
export interface Target { app: AndroidApp; session?: Session; serial: string }

export function useVisiblePage() {
  const [shown, setShown] = useState(!document.hidden);
  useEffect(() => {
    const update = () => setShown(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return shown;
}

function useHost(client: AndroidClient | undefined, visible: boolean) {
  const [state, setState] = useState<HostState>(EMPTY);
  const [error, setError] = useState<Problem>();
  const [loading, setLoading] = useState(true);
  const revision = useRef(0);
  const polling = useRef<Promise<HostState>>();
  const refresh = useCallback(async () => {
    if (!client || !visible || polling.current) return;
    const current = revision.current;
    const request = client.call({ action: 'state' });
    polling.current = request;
    try {
      const snapshot = await request;
      if (current !== revision.current) return;
      setState(snapshot);
      setError(snapshot.deviceError ? problem(snapshot.deviceError) : undefined);
    } catch (reason) {
      if (current === revision.current) setError(problem(reason));
    } finally {
      if (polling.current === request) polling.current = undefined;
      if (current === revision.current) setLoading(false);
    }
  }, [client, visible]);
  useEffect(() => {
    if (!client || !visible) return;
    let current = true;
    // Wait for a previous visibility cycle's request, without delaying restoration until the next poll.
    const start = () => { if (current) void refresh(); };
    if (polling.current) void polling.current.then(start, start);
    else queueMicrotask(start);
    const timer = window.setInterval(refresh, INTERVAL);
    return () => { current = false; window.clearInterval(timer); revision.current++; };
  }, [client, visible, refresh]);
  const update = useCallback((change: (items: Session[]) => Session[]) => {
    revision.current++;
    setState(current => ({ ...current, sessions: change(current.sessions) }));
  }, []);
  return { ...state, loading: !!client && loading, error, refresh, update };
}

function useApps(client?: AndroidClient, serial?: string) {
  const [snapshot, setSnapshot] = useState<{ serial: string; apps: AndroidApp[] }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Problem>();
  const [reload, setReload] = useState(0);
  const force = useRef(false);
  useEffect(() => {
    setError(undefined);
    if (!client || !serial) { setLoading(false); return; }
    let current = true;
    const load = async () => {
      setLoading(true);
      const apps: AndroidApp[] = [];
      const refresh = force.current;
      force.current = false;
      for (;;) {
        const page = await client.call({ action: 'apps', serial, offset: apps.length, refresh });
        if (!current) return;
        apps.push(...page.apps);
        if (!page.apps.length || apps.length >= page.total) break;
      }
      apps.sort((a, b) => a.name.localeCompare(b.name));
      setSnapshot({ serial, apps });
    };
    void load().catch(reason => { if (current) setError(problem(reason)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [client, serial, reload]);
  return { apps: snapshot && snapshot.serial === serial ? snapshot.apps : [], loading, error,
    refresh: () => { force.current = true; setReload(value => value + 1); } };
}

function usePreferences(scope: string, serial: string) {
  const key = scope + '/apps/' + serial;
  const [revision, setRevision] = useState(0);
  const stored = useMemo(() => preferences(key), [key, revision]);
  const change = (id: string, target: 'favorites' | 'recent') => {
    const current = preferences(key);
    const list = current[target];
    const next = list.filter(item => item !== id);
    if (target === 'recent' || !list.includes(id)) next.unshift(id);
    current[target] = target === 'recent' ? next.slice(0, 48) : next;
    save(key, JSON.stringify(current));
    setRevision(value => value + 1);
  };
  return { ...stored, favorite: (id: string) => change(id, 'favorites'), used: (id: string) => change(id, 'recent') };
}

function upsert(items: Session[], tab: Session, previous = tab.id) {
  const index = items.findIndex(item => item.id === previous || item.id === tab.id);
  return index === -1 ? [...items, tab] : items.map((item, i) => i === index ? tab : item);
}

export function useWorkspace(scope: string, client?: AndroidClient) {
  const visible = useVisiblePage();
  const host = useHost(client, visible);
  const [wanted, setWanted] = useState(() => recall(scope + '/device'));
  const [selected, setSelected] = useState(() => recall(scope + '/selected'));
  const [error, setError] = useState<Problem>();
  const [busy, setBusy] = useState<AndroidApp | true>();
  const operations = useRef(Promise.resolve());
  const selection = useRef(0);
  useEffect(() => () => { selection.current++; }, []);
  const device = host.devices.find(item => item.serial === wanted)
    ?? host.devices.find(item => item.status === 'online') ?? host.devices[0];
  const serial = device?.serial ?? wanted;
  const catalog = useApps(visible ? client : undefined, device?.status === 'online' ? serial : undefined);
  const prefs = usePreferences(scope, serial);
  const tabs = host.sessions;
  const localTabs = useMemo(() => tabs.filter(tab => tab.serial === serial), [tabs, serial]);
  // Keep interrupted sessions selectable for restart, outside the running list and count.
  const running = useMemo(() => localTabs.filter(tab => tab.connected), [localTabs]);
  const active = localTabs.find(tab => tab.id === selected) ?? localTabs[0];
  const resized = useCallback((tab: Session) => {
    host.update(items => items.map(item => item.id === tab.id && item.config.fit ? tab : item));
  }, [host.update]);

  const choose = (serial: string, id = '') => {
    selection.current++;
    setError(undefined);
    setWanted(serial);
    setSelected(id);
    save(scope + '/device', serial);
    save(scope + '/selected', id);
  };

  const select = (tab: Session) => {
    choose(tab.serial, tab.id);
    if (tab.serial === serial) prefs.used(tab.app.package);
  };

  // Preserve clicks on other apps while a previous launch waits for its Android display.
  const run = (app: AndroidApp | true, work: (client: AndroidClient) => Promise<void>) => {
    if (!client) return;
    const execute = async () => {
      setError(undefined);
      setBusy(app);
      try { await work(client); }
      catch (reason) { setError(problem(reason)); void host.refresh(); }
      finally { setBusy(undefined); }
    };
    operations.current = operations.current.then(execute, execute);
    return operations.current;
  };

  const open = (target: Target, config?: DisplayConfig, restart = false) => {
    const { app, session, serial } = target;
    if (session && !config && !restart) return select(session);
    const current = ++selection.current;
    const next = config ?? session?.config ?? DEFAULT_CONFIG;
    const restarting = restart || !!session && (!session.connected || needsRestart(session.config, next));
    void run(session && !restarting ? true : app, async client => {
      let tab: Session;
      if (!session) {
        const codec = await supportedCodec();
        tab = await client.call({ action: 'open', serial, package: app.package, config: { ...next, codec } });
      } else if (restarting) {
        const codec = await supportedCodec();
        tab = await client.call({ action: 'restart', id: session.id, config: { ...next, codec } });
      } else {
        tab = await client.call({ action: 'resize', id: session.id,
          width: next.width, height: next.height, fit: next.fit });
      }
      host.update(items => upsert(items, tab, session?.id));
      if (selection.current === current) select(tab);
    });
  };

  const close = (tab: Session) => run(true, async client => {
    const current = selection.current;
    await client.call({ action: 'close', id: tab.id });
    host.update(items => items.filter(item => item.id !== tab.id));
    if (active?.id !== tab.id || selection.current !== current) return;
    const next = selectedAfterClose(tabs, tab.id, tab.id);
    const other = tabs.find(item => item.id === next);
    choose(other?.serial ?? serial, next);
  });

  const refresh = () => { setError(undefined); void host.refresh(); catalog.refresh(); };
  const target = (app: AndroidApp, deviceSerial = serial): Target => ({
    app, serial: deviceSerial,
    session: tabs.find(tab => tab.serial === deviceSerial && tab.app.package === app.package),
  });
  return { visible, client, device, devices: host.devices, serial, tabs, running, active, choose, select, open, close,
    scope, target, prefs, catalog, resized, busy: !!busy, opening: busy === true ? undefined : busy,
    refresh, loading: host.loading, error: error ?? host.error ?? catalog.error };
}

export type Workspace = ReturnType<typeof useWorkspace>;
