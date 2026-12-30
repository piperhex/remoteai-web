import { useEffect, useRef, useState } from 'react';
import { failureCode, isSourceList, replaceResult, sourceKey, type Failure, type FingerprintTransport,
  type Result, type Source, type SourceId, type Target } from './protocol';
import { runChecks } from './runChecks';

interface Active {
  stop: AbortController;
  dispose: AbortController;
}

export function useFingerprint(transport: FingerprintTransport, ready: boolean, initial?: SourceId) {
  const [sources, setSources] = useState<Source[]>();
  const [loadError, setLoadError] = useState<Failure>();
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(() => new Set(initial ? [sourceKey(initial)] : []));
  const [models, setModels] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Result[]>([]);
  const [phase, setPhase] = useState<'idle' | 'running' | 'cancelling'>('idle');
  const active = useRef<Active>();

  useEffect(() => {
    if (!ready || sources) return;
    let stale = false;
    setLoadError(undefined);
    transport.request<Source[]>({ action: 'list' }).then(items => {
      if (stale) return;
      if (!isSourceList(items)) { setLoadError('disconnected'); return; }
      const index = initial ? items.findIndex(source => sourceKey(source) === sourceKey(initial)) : -1;
      setSources(index > 0 ? [items[index], ...items.slice(0, index), ...items.slice(index + 1)] : items);
    }, error => { if (!stale) setLoadError(failureCode(error)); });
    return () => { stale = true; };
  }, [ready, sources, revision, transport, initial]);

  useEffect(() => () => {
    active.current?.dispose.abort();
    active.current?.stop.abort();
    active.current = undefined;
  }, [transport]);

  function stop() {
    if (!active.current) return;
    setPhase('cancelling');
    active.current.stop.abort();
  }
  useEffect(() => { if (!ready) stop(); }, [ready]);

  function select(source: SourceId, checked: boolean) {
    const key = sourceKey(source);
    setSelected(current => {
      const next = new Set(current);
      if (checked) next.add(key); else next.delete(key);
      return next;
    });
  }

  function choose(source: SourceId, model: string) {
    setModels(current => ({ ...current, [sourceKey(source)]: model }));
    select(source, true);
  }

  const chosen = (source: Source) => models[sourceKey(source)] ?? source.model;
  const targets: Target[] = (sources ?? []).filter(item => selected.has(sourceKey(item)))
    .map(item => ({ kind: item.kind, id: item.id, model: chosen(item) }));

  async function start(batch: Target[]) {
    if (!ready || active.current || !batch.length) return;
    const job = { stop: new AbortController(), dispose: new AbortController() };
    active.current = job;
    setPhase('running');
    setResults(previous => batch.reduce((items, target) => replaceResult(items, { target }), previous));
    function update(result: Result) {
      if (active.current === job) setResults(items => replaceResult(items, result));
    }
    try {
      await runChecks({ transport, signal: job.stop.signal, disposed: job.dispose.signal, update }, batch);
    } finally {
      if (active.current === job) {
        active.current = undefined;
        setPhase('idle');
      }
    }
  }

  const missing = initial && sources && !sources.some(source => sourceKey(source) === sourceKey(initial));
  return {
    sources, selected, select, choose, chosen, targets, start, stop, results, phase, missing,
    busy: phase !== 'idle', loadError, reload: () => setRevision(value => value + 1),
  };
}
