import { ANDROID_DISPLAY, type AndroidClient, type HostState, type Session } from '../protocol';
import { randomUUID } from '../../crypto/randomUUID';
import { HostChannel, type Request } from './channel';
import { Gateway, updateSessions, type Change } from './gateway';
import { catalog, placements, remember } from './order';
import { SessionRecovery } from './recovery';
import { failure, initialSnapshot, MAIN, owner, type Action, type Dock, type Driver, type Failure, type Layout,
  type Port, type Snapshot, type UserAction } from './types';

const PREPARE_MS = 14_000;
const DRAG_MS = 85_000;
const RECENT_DRAGS = 32;
const LEGACY_STATE_MS = 5_000;

interface Peer {
  channel: HostChannel;
  client: AndroidClient;
  closing?: string;
  lastHost?: HostState;
}

/** A single observer per host. All windows share discovery, catalog invalidation and
 * the authenticated session client. No per-frame data is stored in a layout snapshot. */
export class WorkspaceHub implements Port {
  readonly id = MAIN;
  private state = initialSnapshot();
  private peers = new Map<string, Peer>();
  private docks = new Map<string, Dock>();
  private visibleIds = new Set<string>();
  private listeners = new Set<() => void>();
  private release?: () => void;
  private idle?: () => void;
  private mutation: Promise<unknown> = Promise.resolve();
  private operations = 0;
  private revision = 0;
  private reading?: Promise<void>;
  private refreshOnce = false;
  private stopWatching?: () => void;
  private expiry?: number;
  private retiredDrags: string[] = [];
  private gateway = new Gateway({
    client: () => this.source,
    layout: () => this.state.layout,
    host: () => this.state.host,
    command: (actor, action) => this.command(actor, action),
    change: change => this.change(change),
  });
  private recovery = new SessionRecovery({ snapshot: () => this.state, restart: tab => this.reconnect(tab) });

  client = this.gateway.forWindow(MAIN);
  get native() { return this.driver.native; }

  constructor(public scope: string, public source: AndroidClient, public driver: Driver) {}

  setSource(source: AndroidClient) {
    if (this.source === source) return;
    this.recovery.pause();
    this.revision++;
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.source = source;
    this.observe();
  }

  snapshot = () => this.state;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
      queueMicrotask(() => this.cleanup());
    };
  };

  start(idle: () => void, scope = this.scope) {
    this.idle = idle;
    if (this.scope !== scope) {
      this.scope = scope;
      this.peers.forEach((_, id) => this.post(id, true));
    }
    if (this.release) return;
    this.release = this.driver.listen({
      close: (id, prompt) => this.close(id, prompt),
      change: () => { void this.command(MAIN, { kind: 'inspect' }).catch(this.failed); },
      lost: id => this.lost(id),
    });
  }

  private cleanup() {
    if (this.peers.size || this.listeners.size || this.visibleIds.size || this.operations) return;
    this.release?.();
    this.release = undefined;
    this.idle?.();
  }

  private post(id: string, full = false) {
    const peer = this.peers.get(id);
    if (!peer) return;
    const { host, ...snapshot } = this.state;
    const state = { ...snapshot, closing: peer.closing };
    const { epoch } = peer.channel;
    // Drag previews never need another copy of the launcher icons or device catalog.
    if (!full && peer.lastHost === host) return peer.channel.send({ event: 'layout', epoch, state });
    peer.lastHost = host;
    const devices = host.devices.filter(item => host.sessions.some(tab => tab.serial === item.serial));
    const view = { ...state, host: { sessions: host.sessions, devices } };
    peer.channel.send({ event: 'snapshot', epoch, state: view, scope: this.scope,
      local: this.driver.local, native: this.driver.native });
  }

  private publish(part: Partial<Snapshot>) {
    this.state = { ...this.state, ...part };
    this.listeners.forEach(notify => notify());
    this.peers.forEach((_, id) => this.post(id));
  }

  private windows(layout: Layout) {
    for (const { id } of layout.windows) {
      if (id === MAIN || this.peers.has(id)) continue;
      const channel = new HostChannel(id, request => this.fromWindow(id, request));
      this.peers.set(id, { channel, client: this.gateway.forWindow(id) });
    }
    for (const [id, peer] of this.peers) {
      if (layout.windows.some(view => view.id === id)) continue;
      peer.channel.close();
      this.peers.delete(id);
      this.docks.delete(id);
      this.shown(id, false);
    }
  }

  private timer(layout: Layout) {
    const previous = this.state.layout;
    const ticket = layout.pending ?? layout.drag;
    if (ticket?.token === (previous.pending ?? previous.drag)?.token) return;
    window.clearTimeout(this.expiry);
    if (!ticket) return;
    this.expiry = window.setTimeout(() => this.rollback(ticket.token, 'moveFailed'),
      layout.pending ? PREPARE_MS : DRAG_MS);
  }

  private retire(token: string) {
    if (this.retiredDrags.includes(token)) return;
    this.retiredDrags.push(token);
    if (this.retiredDrags.length > RECENT_DRAGS) this.retiredDrags.shift();
  }

  private apply(layout: Layout, updates: Partial<Snapshot> = {}, cancelled = false) {
    this.timer(layout);
    this.windows(layout);
    const old = this.state.layout;
    if (layout.pending && !old.pending) {
      const peer = this.peers.get(layout.pending.source);
      if (peer) peer.closing = undefined;
      if (layout.pending.target === MAIN) this.driver.openMain();
    }
    if (old.drag && !layout.drag) this.retire(old.drag.token);
    if (!cancelled && old.pending && !layout.pending && !layout.windows.some(w => w.id === old.pending?.target
      && w.tabs.includes(old.pending.active))) updates.failure ??= 'moveFailed';
    this.publish({ ...updates, layout });
    this.gateway.revokeMissing();
    if (!updates.host) this.recovery.schedule();
    else if (this.visibleIds.size) this.recovery.observe(updates.host);
    if (!layout.drag && !layout.pending) remember(this.scope, layout, this.state.host.sessions);
  }

  private serialize(task: () => Promise<void>) {
    this.operations++;
    const next = this.mutation.then(task, task).finally(() => {
      this.operations--;
      this.cleanup();
    });
    this.mutation = next.catch(() => undefined);
    return next;
  }

  private command(actor: string, action: Action) {
    return this.serialize(async () => {
      if (action.kind === 'drag' && this.retiredDrags.includes(action.token)) return;
      if (action.kind === 'frame') {
        const plan = this.state.layout.pending;
        if (!plan || plan.token !== action.token || !this.gateway.valid(actor,
          { id: plan.active, binding: action.binding })) throw failure();
      }
      const request = action.kind === 'cancel' ? { kind: action.kind, token: action.token } : action;
      const layout = await this.driver.run(actor, request, [...this.docks.values()]);
      if (action.kind === 'drag' && action.drop) this.retire(action.token);
      if (action.kind === 'bind' || action.kind === 'unbind') return;
      if (action.kind === 'drag' && !action.drop && JSON.stringify(layout.drag) ===
        JSON.stringify(this.state.layout.drag)) return;
      this.apply(layout, { failure: undefined }, action.kind === 'cancel' && !action.failed);
      // An interrupted app moves immediately. There is no pending first frame
      // to bring the dashboard back when the last detached window disappears.
      if (action.kind === 'move' && action.target === MAIN && actor !== MAIN && !layout.pending) this.back();
    });
  }

  private async sync(host: HostState) {
    const data = { ...catalog(this.scope, host.sessions),
      ...placements(this.state.host.sessions, host.sessions, this.gateway.opening) };
    const layout = await this.driver.run(MAIN, { kind: 'sync', catalog: data }, []);
    this.apply(layout, { host, loading: false, error: host.deviceError ?? undefined });
  }

  private async reconnect({ id, config }: Session) {
    this.publish({ reconnecting: id });
    try {
      // Keep selection, tab position and recency unchanged, including for background apps.
      await this.client.call({ action: 'restart', id, config });
    } catch (error) {
      this.refresh();
      throw error;
    } finally { this.publish({ reconnecting: undefined }); }
  }

  private change(change: Change) {
    this.revision++;
    return this.serialize(async () => {
      const host = this.state.host;
      await this.sync({ ...host, sessions: updateSessions(host.sessions, change) });
    });
  }

  private async read() {
    const revision = this.revision;
    try {
      const host = await this.source.call({ action: 'state' });
      await this.serialize(async () => {
        if (this.revision === revision && this.visibleIds.size) await this.sync(host);
      });
    } catch (error) {
      if (revision === this.revision) this.publish({ error: error instanceof Error ? error.message : String(error),
        loading: false });
    }
  }

  refresh = () => {
    if (!this.visibleIds.size) return;
    if (this.reading) { this.refreshOnce = true; return; }
    this.reading = this.read().finally(() => {
      this.reading = undefined;
      if (this.refreshOnce) { this.refreshOnce = false; this.refresh(); }
    });
  };

  private observe() {
    if (!this.visibleIds.size || this.stopWatching) return;
    let active = true;
    let poll: number | undefined;
    const stopPolling = () => { window.clearInterval(poll); poll = undefined; };
    const fallback = () => {
      if (!active || poll !== undefined) return;
      this.refresh();
      // Older hosts cannot notify us that a phone has returned. Only poll for open tabs.
      poll = window.setInterval(() => {
        if (this.state.host.sessions.length && !this.reading) this.refresh();
      }, LEGACY_STATE_MS);
    };
    const stop = this.source.watch?.<HostState>({ operation: ANDROID_DISPLAY, request: { action: 'state' } },
      host => {
        if (!active) return;
        stopPolling();
        const revision = ++this.revision;
        void this.serialize(async () => {
          if (active && this.revision === revision && this.visibleIds.size) await this.sync(host);
        }).catch(this.failed);
      }, fallback);
    if (!stop) fallback();
    this.stopWatching = () => { active = false; stopPolling(); stop?.(); };
  }

  private shown(id: string, value: boolean) {
    const wasVisible = this.visibleIds.size > 0;
    if (value) this.visibleIds.add(id);
    else this.visibleIds.delete(id);
    if (!this.visibleIds.size) {
      this.recovery.pause();
      this.stopWatching?.();
      this.stopWatching = undefined;
      this.revision++;
      queueMicrotask(() => this.cleanup());
    } else if (!wasVisible) {
      queueMicrotask(() => this.observe());
    }
  }

  private rollback(token: string, issue?: Failure) {
    void this.command(MAIN, { kind: 'cancel', token }).catch(() => undefined).finally(() => {
      if (issue) this.publish({ failure: issue });
    });
  }

  private failed = (reason: unknown) => {
    const message = reason instanceof Error ? reason.message : String(reason);
    const issues: Failure[] = ['popupBlocked', 'dragUnavailable'];
    const issue = issues.find(code => message === failure(code).message) ?? 'moveFailed';
    const { pending, drag } = this.state.layout;
    const ticket = pending ?? drag;
    if (ticket) this.rollback(ticket.token, issue);
    else this.publish({ failure: issue });
  };

  private async action(actor: string, action: UserAction) {
    if (!['drag', 'move', 'select', 'cancel', 'pin', 'fullscreen', 'frame'].includes(action.kind)) throw failure();
    if (action.kind === 'select' && actor !== MAIN) {
      const target = owner(this.state.layout, action.id);
      if (target && target.id !== actor) {
        const session = this.state.host.sessions.find(tab => tab.id === action.id);
        if (!session || !this.gateway.canLaunch(actor, session.serial)) throw failure();
        if (target.id === MAIN) this.back();
        actor = MAIN;
      }
    }
    try { await this.command(actor, action); }
    catch (error) {
      if (action.kind === 'cancel') return;
      const { pending, drag } = this.state.layout;
      if (action.kind === 'frame' && action.token !== pending?.token) return;
      if (action.kind === 'drag' && (pending || (drag && action.token !== drag.token))) return;
      if (action.kind === 'drag') this.retire(action.token);
      if (action.kind !== 'frame' && action.kind !== 'drag' && (pending || drag)) return;
      this.failed(error);
    }
  }

  private close(id: string, prompt = randomUUID()) {
    const peer = this.peers.get(id);
    const { pending, drag } = this.state.layout;
    if (!peer) return;
    if (pending?.target === id || pending?.source === id) this.rollback(pending.token);
    if (drag) this.rollback(drag.token);
    peer.closing = prompt;
    this.post(id);
  }

  private lost(id: string) {
    if (this.peers.has(id)) void this.command(id, { kind: 'lost' }).catch(() => undefined);
  }

  private async end(id: string) {
    const peer = this.peers.get(id);
    const view = this.state.layout.windows.find(item => item.id === id);
    if (!view || !peer || this.state.layout.pending || this.state.layout.drag) throw failure();
    peer.closing = undefined;
    this.post(id);
    for (const tab of view.tabs) await peer.client.call({ action: 'close', id: tab });
  }

  private async fromWindow(id: string, request: Request) {
    const peer = this.peers.get(id);
    if (!peer) throw failure();
    switch (request.method) {
      case 'hello': return this.post(id, true);
      case 'gone': {
        this.shown(id, false);
        this.gateway.revokeWindow(id);
        if (!this.native) this.lost(id);
        return;
      }
      case 'visible': return this.shown(id, request.shown);
      case 'android': return peer.client.call(request.request);
      case 'read': return peer.client.read(request.reader);
      case 'act': return this.action(id, request.action);
      case 'area': return this.setArea(id, request.dock);
      case 'refresh': return this.refresh();
      case 'closeWindow': return this.close(id);
      case 'endAll': return this.end(id);
      case 'back': return this.back();
      case 'dismiss': peer.closing = undefined; this.dismiss();
    }
  }

  private setArea(id: string, dock?: Dock) {
    if (dock && dock.window === id) this.docks.set(id, dock);
    else this.docks.delete(id);
  }

  visible = (shown: boolean) => this.shown(MAIN, shown);
  area = (dock?: Dock) => this.setArea(MAIN, dock);
  act = (action: UserAction) => this.action(MAIN, action);
  dismiss = () => this.publish({ failure: undefined });
  back = () => { this.driver.openMain(); this.driver.focusMain?.(); };
  closeWindow = () => undefined;
  endAll = async () => { throw failure(); };
}
