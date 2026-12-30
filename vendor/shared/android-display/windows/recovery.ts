import type { HostState, Session } from '../protocol';
import type { Snapshot } from './types';

// A newly authorized phone may be visible before Android can start secondary displays.
const RETRY_DELAYS = [2_000, 6_000];
interface Attempt { failures: number; due: number }
interface Options {
  snapshot: () => Snapshot;
  restart: (tab: Session) => Promise<void>;
}

/** One queue per host, including background tabs and tabs in detached windows. */
export class SessionRecovery {
  private attempts = new Map<string, Attempt>();
  private timer?: number;
  private running = false;
  private paused = true;

  constructor(private options: Options) {}

  pause() {
    this.paused = true;
    window.clearTimeout(this.timer);
  }

  observe(host: HostState) {
    if (host.deviceError) return this.pause();
    this.paused = false;
    const online = new Set(host.devices.filter(item => item.status === 'online').map(item => item.serial));
    const next = new Map<string, Attempt>();
    for (const tab of host.sessions) {
      if (!online.has(tab.serial)) {
        next.set(tab.id, { failures: 0, due: 0 });
      } else if (!tab.connected) {
        const prior = this.attempts.get(tab.id);
        // An encoder error on a phone that never went away is still a manual restart.
        if (prior || tab.deviceReconnected) next.set(tab.id, prior ?? { failures: 0, due: 0 });
      }
    }
    this.attempts = next;
    this.schedule();
  }

  schedule() {
    window.clearTimeout(this.timer);
    const { host, layout } = this.options.snapshot();
    if (this.paused || this.running || layout.pending || layout.drag) return;
    const ready = host.sessions.flatMap(tab => {
      const attempt = this.attempts.get(tab.id);
      if (!attempt || tab.connected || !Number.isFinite(attempt.due)) return [];
      const online = host.devices.some(device => device.serial === tab.serial && device.status === 'online');
      return online ? [{ tab, due: attempt.due }] : [];
    });
    const next = ready.sort((a, b) => a.due - b.due)[0];
    if (!next) return;
    this.timer = window.setTimeout(() => { void this.run(next.tab); }, Math.max(0, next.due - Date.now()));
  }

  private async run(tab: Session) {
    const attempt = this.attempts.get(tab.id);
    if (!attempt || this.paused || this.running) return;
    this.running = true;
    try {
      await this.options.restart(tab);
      this.attempts.delete(tab.id);
    } catch {
      // Keep the original tab and manual retry after the bounded automatic attempts.
      const delay = RETRY_DELAYS[attempt.failures++];
      attempt.due = delay ? Date.now() + delay : Infinity;
    } finally {
      this.running = false;
      this.schedule();
    }
  }
}
