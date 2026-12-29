import { useEffect, useState } from 'react';
import { getGuiToolWatch } from '../../remote-chat/toolUpdates';
import type { SshApi } from '../ssh';
import { serverRates, type TimedSample } from './serverMetrics';

interface Reading extends ReturnType<typeof serverRates> { values: TimedSample['values'] }

type Monitor = NonNullable<SshApi['monitor']>;
const inflight = new WeakMap<Monitor, Map<string, Promise<TimedSample>>>();

// Reattaching a view or returning quickly to a tab can reuse its unfinished sample.
function sample(monitor: Monitor, id: string) {
  const requests = inflight.get(monitor) ?? new Map<string, Promise<TimedSample>>();
  const pending = requests.get(id);
  if (pending) return pending;
  inflight.set(monitor, requests);
  const start = performance.now();
  const request = monitor(id).then(values => {
    if (!values || !('cpu' in values)) throw new Error();
    return { values, time: (start + performance.now()) / 2 };
  }).finally(() => requests.delete(id));
  requests.set(id, request);
  return request;
}

export function useServerMonitor(api: SshApi, id: string, enabled: boolean) {
  const [reading, setReading] = useState<Reading>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setReading(undefined);
    setFailed(false);
    if (!enabled || !api.monitor) return;
    const monitor = api.monitor;
    const watch = getGuiToolWatch(monitor);
    let generation = 0;
    let stop: (() => void) | undefined;
    const visibility = () => {
      const current = ++generation;
      stop?.();
      stop = undefined;
      if (document.hidden) return;
      let previous: TimedSample | undefined;
      const receive = (next: TimedSample) => {
        if (generation !== current || document.hidden || !next.values || !('cpu' in next.values)) return;
        setReading({ values: next.values, ...serverRates(next, previous) });
        setFailed(false);
        previous = next;
      };
      const legacy = () => {
        if (generation !== current) return;
        void sample(monitor, id).then(receive).catch(() => {
          if (generation === current) { setReading(undefined); setFailed(true); }
        });
      };
      if (watch) stop = watch<TimedSample['values']>({ operation: 'guiTerminalSshMonitor', id },
        values => receive({ values, time: performance.now() }), legacy, () => { previous = undefined; });
      else legacy();
    };
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      generation++;
      stop?.();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [api, id, enabled]);
  return { reading: enabled ? reading : undefined, unavailable: failed || !api.monitor || !enabled };
}
