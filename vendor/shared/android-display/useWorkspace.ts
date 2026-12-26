import { useEffect, useMemo, useRef, useState } from 'react';
import { supportedCodec } from './media';
import { DEFAULT_CONFIG, needsRestart, preferences, problem, recall, save } from './model';
import type { AndroidApp, AndroidClient, DisplayConfig, Session } from './protocol';
import { usePort, type WindowOptions } from './windows/usePort';
import { join, MAIN } from './windows/types';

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

export function useWorkspace(scope: string, source?: AndroidClient, options?: WindowOptions) {
  const visible = useVisiblePage();
  const { port, state } = usePort(scope, source, visible, options);
  const { host, layout, loading, failure, closing } = state;
  const client = port?.client;
  const id = port?.id ?? MAIN;
  const { incoming, outgoing, selected, window, preview } = join(layout, id);
  const detached = id !== MAIN;
  const [wanted, setWanted] = useState(() => recall(scope + '/device'));
  const [picked, setPicked] = useState<{ serial: string; when?: string | null }>();
  const [error, setError] = useState<Problem>();
  const [busy, setBusy] = useState<AndroidApp | true>();
  const operations = useRef(Promise.resolve());
  const selection = useRef(0);
  useEffect(() => () => { selection.current++; }, []);

  const tabs = useMemo(() => window?.tabs.flatMap(id => host.sessions.find(tab => tab.id === id) ?? []) ?? [],
    [window, host.sessions]);
  const current = host.sessions.find(tab => tab.id === selected);
  const manual = picked && picked.when === selected ? picked.serial : undefined;
  const requested = manual ?? current?.serial ?? wanted;
  const device = host.devices.find(item => item.serial === requested)
    ?? host.devices.find(item => item.status === 'online') ?? host.devices[0];
  const serial = device?.serial ?? requested;
  const active = manual && current?.serial !== manual ? undefined : current;
  const catalog = useApps(visible && !detached ? client : undefined, device?.status === 'online' ? serial : undefined);
  const prefs = usePreferences(scope, serial);
  const running = useMemo(() => host.sessions.filter(tab => tab.serial === serial && tab.connected),
    [host.sessions, serial]);
  useEffect(() => {
    if (picked && picked.when !== selected) setPicked(undefined);
    if (!detached && active && !incoming) {
      setWanted(active.serial);
      save(scope + '/device', active.serial);
    }
  }, [active, incoming, scope, detached, picked, selected]);

  const select = (tab: Session) => {
    selection.current++;
    setPicked(undefined);
    setError(undefined);
    if (tab.serial === serial) prefs.used(tab.app.package);
    void port?.act({ kind: 'select', id: tab.id });
  };

  const choose = (serial: string) => {
    selection.current++;
    setError(undefined);
    setWanted(serial);
    save(scope + '/device', serial);
    const next = tabs.find(tab => tab.serial === serial);
    if (next) select(next);
    else setPicked({ serial, when: selected });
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
    scope, target, prefs, catalog, busy: !!busy || !!layout.pending, opening: busy === true ? undefined : busy,
    refresh, loading: !!client && loading, error: error ?? hostError ?? catalog.error };
}

export type Workspace = ReturnType<typeof useWorkspace>;
