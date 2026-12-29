import { useEffect, useMemo, useRef, useState } from 'react';
import { getGuiToolWatch } from '../../remote-chat/toolUpdates';
import { groupAgents, type ReadRunningAgents, type RunningAgent } from './model';

interface Sample {
  read: ReadRunningAgents;
  agents: RunningAgent[];
  receivedAt: number;
  stale: boolean;
}

const MAX_BATCH = 100;
const empty = groupAgents([]);

async function readBatch(read: ReadRunningAgents, ids: string[]) {
  const agents: RunningAgent[] = [];
  for (let offset = 0; offset < ids.length; offset += MAX_BATCH) {
    const batch = ids.slice(offset, offset + MAX_BATCH);
    const result = await read(batch);
    agents.push(...result.filter(agent => batch.includes(agent.parentId)));
  }
  return agents;
}

/** Bounded watches for all parents in the panel, including those outside the viewport. */
export function useRunningAgents(read: ReadRunningAgents | undefined, ids: string[]) {
  const key = JSON.stringify([...new Set(ids)].sort());
  const [sample, setSample] = useState<Sample>();
  const pending = useRef<{ read: ReadRunningAgents; done: Promise<void> }>();
  useEffect(() => {
    if (!read || key === '[]') {
      setSample(undefined);
      return;
    }
    const threadIds: string[] = JSON.parse(key);
    let stopped = false;
    const watch = getGuiToolWatch(read);
    let stops: Array<() => void> = [];
    let generation = 0;
    const refresh = () => {
      if (stopped || pending.current?.read === read || document.hidden) return;
      const token = generation;
      const done = readBatch(read, threadIds).then(agents => {
        if (!stopped && token === generation) setSample(agents.length ? { read, agents, receivedAt: Date.now(), stale: false } : undefined);
      }).catch(() => {
        if (!stopped && token === generation) setSample(last => last?.read === read ? { ...last, stale: true } : undefined);
      }).finally(() => { if (pending.current?.done === done) pending.current = undefined; });
      pending.current = { read, done };
    };
    const reset = () => {
      generation++;
      stops.forEach(stop => stop());
      stops = [];
    };
    const fallback = () => {
      if (pending.current?.read === read) void pending.current.done.then(refresh);
      else refresh();
    };
    const schedule = () => {
      reset();
      if (document.hidden) return;
      if (!watch) { fallback(); return; }
      const token = generation;
      const groups = new Map<number, RunningAgent[]>();
      for (let offset = 0; offset < threadIds.length; offset += MAX_BATCH) {
        const batch = threadIds.slice(offset, offset + MAX_BATCH);
        const stop = watch<RunningAgent[]>({ operation: 'runningAgents', threadIds: batch }, rows => {
          if (stopped || token !== generation || !Array.isArray(rows)) return;
          groups.set(offset, rows.filter(agent => agent && batch.includes(agent.parentId)));
          const agents = Array.from(groups.values()).flat();
          setSample(agents.length ? { read, agents, receivedAt: Date.now(), stale: false } : undefined);
        }, () => {
          if (token !== generation || stopped) return;
          reset();
          fallback();
        });
        if (token !== generation) { stop(); break; }
        stops.push(stop);
      }
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      stopped = true;
      reset();
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [key, read]);
  return useMemo(() => {
    if (!sample || sample.read !== read) return { ...empty, receivedAt: 0, stale: false };
    const { receivedAt, stale } = sample;
    const current = new Set<string>(JSON.parse(key));
    return { ...groupAgents(sample.agents.filter(agent => current.has(agent.parentId))), receivedAt, stale };
  }, [sample, read, key]);
}
