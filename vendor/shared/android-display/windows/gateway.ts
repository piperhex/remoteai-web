import type { AndroidClient, Binding, DisplayRequest, HostState, Reply, Session } from '../protocol';
import { appKey } from './order';
import { failure, MAIN, owner, renderer, type Action, type Layout } from './types';

export type Change = { kind: 'close'; id: string } | { kind: 'upsert'; tab: Session; previous?: string };

interface Environment {
  client: () => AndroidClient;
  layout: () => Layout;
  host: () => HostState;
  command: (actor: string, request: Action) => Promise<void>;
  change: (update: Change) => Promise<void>;
}
const replaced = () => new Error('client.androidDisplay.replaced');

type Route = Binding & { actor: string };

/** One acquisition queue per session, shared by all viewing windows. Old asynchronous
 * acquisitions must finish detaching before their successor can own the display. */
export class Gateway {
  private routes = new Map<string, Route>();
  private acquisitions = new Map<string, Promise<unknown>>();
  private launches = new Map<string, string>();
  private restarts = new Map<string, Promise<Session>>();
  private closing = new Set<string>();

  get opening(): ReadonlyMap<string, string> { return this.launches; }

  constructor(private env: Environment) {}

  /** A detached launcher can only use the phone selected in its own window. */
  canLaunch(actor: string, serial: string) {
    const { windows, pending, drag } = this.env.layout();
    const selected = windows.find(view => view.id === actor)?.selected;
    const host = this.env.host();
    return !pending && !drag && host.sessions.some(tab => tab.id === selected && tab.serial === serial)
      && host.devices.some(device => device.serial === serial && device.status === 'online');
  }

  private async launch(actor: string, request: Extract<DisplayRequest, { action: 'open' }>) {
    const key = appKey(request.serial, request.package);
    if (this.launches.has(key)) throw new Error('client.androidDisplay.unavailable');
    this.launches.set(key, actor);
    try {
      const tab = await this.env.client().call(request);
      await this.env.change({ kind: 'upsert', tab });
      return tab;
    } finally { this.launches.delete(key); }
  }

  private async changeSession(request: Extract<DisplayRequest, { action: 'restart' | 'resize' }>) {
    const tab = await this.env.client().call(request);
    await this.env.change({ kind: 'upsert', tab, previous: request.id });
    return tab;
  }

  private async close(id: string) {
    this.closing.add(id);
    try {
      // A close during recovery must close the new session even if its ID has already changed.
      const restarted = await this.restarts.get(id)?.catch(() => undefined);
      const target = restarted?.id ?? id;
      await this.env.client().call({ action: 'close', id: target });
      await this.env.change({ kind: 'close', id: target });
    } finally { this.closing.delete(id); }
  }

  forWindow(actor: string): AndroidClient {
    return {
      call: <R extends DisplayRequest>(request: R) => this.request(actor, request) as Promise<Reply<R>>,
      read: async reader => {
        if (!this.valid(actor, reader)) throw replaced();
        const data = await this.env.client().read(reader);
        if (!this.valid(actor, reader)) throw replaced();
        return data;
      },
    };
  }

  valid(actor: string, value: Binding) {
    const current = this.routes.get(value.id);
    return renderer(this.env.layout(), value.id) === actor && current?.actor === actor
      && current.binding === value.binding;
  }

  private async detach(route: Route) {
    const { actor, id, binding } = route;
    if (this.routes.get(id) === route) this.routes.delete(id);
    try { await this.env.client().call({ action: 'detach', id, binding }); }
    catch { /* A disconnected host will also revoke the viewer lease. */ }
    // A late detach must not undo a new renderer, even in the same window.
    await this.env.command(actor, { kind: 'unbind', id, binding }).catch(() => undefined);
  }

  revokeMissing() {
    for (const route of this.routes.values()) {
      if (!this.valid(route.actor, route)) void this.detach(route);
    }
  }

  revokeWindow(actor: string) {
    for (const route of this.routes.values()) if (route.actor === actor) void this.detach(route);
  }

  private async acquire(actor: string, request: Extract<DisplayRequest, { action: 'attach' }>) {
    const { id } = request;
    if (renderer(this.env.layout(), id) !== actor) throw replaced();
    const { binding } = await this.env.client().call(request);
    const route = { actor, id, binding };
    try {
      if (renderer(this.env.layout(), id) !== actor) throw replaced();
      await this.env.command(actor, { kind: 'bind', id, binding });
      if (renderer(this.env.layout(), id) !== actor) throw replaced();
      this.routes.set(id, route);
      return { binding };
    } catch (error) {
      void this.detach(route);
      throw error;
    }
  }

  private attach(actor: string, request: Extract<DisplayRequest, { action: 'attach' }>) {
    const { id } = request;
    const next = Promise.resolve(this.acquisitions.get(id)).catch(() => undefined)
      .then(() => this.acquire(actor, request));
    this.acquisitions.set(id, next);
    return next.finally(() => {
      if (this.acquisitions.get(id) === next) this.acquisitions.delete(id);
    });
  }

  private async request(actor: string, request: DisplayRequest) {
    const layout = this.env.layout();
    switch (request.action) {
      case 'attach': return this.attach(actor, request);
      case 'detach': {
        const route = this.routes.get(request.id);
        if (route && route.actor === actor && route.binding === request.binding) return this.detach(route);
        return;
      }
      case 'read': throw replaced(); // Media is available only on the bounded reader route.
      case 'reset':
      case 'input':
        if (!this.valid(actor, request)) throw replaced();
        if (request.action === 'input' && owner(layout, request.id)?.id !== actor) throw replaced();
        return this.env.client().call(request);
      case 'resize':
      case 'restart':
      case 'close': {
        const own = owner(layout, request.id);
        if (!own || (actor !== MAIN && own.id !== actor) || layout.pending?.ids.includes(request.id)) throw replaced();
        if (this.closing.has(request.id)) throw replaced();
        if (request.action === 'close') return this.close(request.id);
        if (this.restarts.has(request.id)) throw replaced();
        if (request.action === 'resize') return this.changeSession(request);
        const restart = this.changeSession(request);
        this.restarts.set(request.id, restart);
        try { return await restart; }
        finally { this.restarts.delete(request.id); }
      }
      case 'apps':
      case 'open':
        if (actor !== MAIN && !this.canLaunch(actor, request.serial)) throw failure();
        return request.action === 'apps' ? this.env.client().call(request) : this.launch(actor, request);
      default:
        if (actor !== MAIN) throw failure();
        return this.env.client().call(request);
    }
  }
}

export function updateSessions(tabs: Session[], change: Change) {
  if (change.kind === 'close') return tabs.filter(tab => tab.id !== change.id);
  const index = tabs.findIndex(tab => tab.id === change.previous || tab.id === change.tab.id);
  if (index < 0) return [...tabs, change.tab];
  return tabs.map((tab, current) => current === index ? change.tab : tab);
}
