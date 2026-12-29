import { useEffect, useRef, useState } from 'react';
import { useStatusRefreshMinutes } from './preferences';
import { subscribeClientUpdate } from '../realtime/topicStore';
import { serviceHealth, type CodexServiceStatus, type ReadCodexServiceStatus } from './status';

export function useCodexServiceStatus(read: ReadCodexServiceStatus | undefined, active: boolean) {
  const minutes = useStatusRefreshMinutes();
  const pending = useRef(new Map<ReadCodexServiceStatus, Promise<CodexServiceStatus>>());
  const [snapshot, setSnapshot] = useState<{ read: ReadCodexServiceStatus; value?: CodexServiceStatus }>();
  useEffect(() => {
    if (!active || !read) return;
    let stopped = false;
    let pushed = false;
    let shown = -Infinity;
    let scheduled: ReturnType<typeof setTimeout> | undefined;
    const display = (value: CodexServiceStatus) => {
      shown = Date.now();
      setSnapshot({ read, value });
    };
    const stopStatus = subscribeClientUpdate('codex-status', data => {
      const value = data as CodexServiceStatus;
      if (![value?.api, value?.cli].every(status => ['unknown', 'operational', 'disrupted'].includes(status))) return;
      pushed = true;
      clearTimeout(scheduled);
      // The preference limits presentation frequency. No network read runs when this timeout fires.
      const delay = shown + minutes * 60_000 - Date.now();
      if (delay <= 0) display(value);
      else scheduled = setTimeout(() => display(value), delay);
    });
    const fallback = async () => {
      if (pushed) return;
      const request = pending.current.get(read) ?? Promise.resolve().then(read);
      pending.current.set(read, request);
      try {
        const value = await request;
        if (!stopped && !pushed) setSnapshot({ read, value });
      } catch {
        if (!stopped && !pushed) setSnapshot({ read });
      } finally { pending.current.delete(read); }
    };
    const stopFallback = subscribeClientUpdate('unavailable', () => void fallback());
    const reset = subscribeClientUpdate('reset', () => {
      clearTimeout(scheduled);
      pushed = false;
      shown = -Infinity;
      setSnapshot(undefined);
    });
    return () => {
      stopped = true;
      clearTimeout(scheduled);
      stopStatus();
      stopFallback();
      reset();
    };
  }, [read, active, minutes]);
  return serviceHealth(active && snapshot?.read === read ? snapshot?.value : undefined);
}
