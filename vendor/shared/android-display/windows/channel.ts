import type { AndroidClient, DisplayRequest, Reader } from '../protocol';
import { randomUUID } from '../../crypto/randomUUID';
import { failure, initialSnapshot, type Dock, type Port, type Snapshot, type UserAction } from './types';

export type Request =
  | { method: 'hello' | 'gone' | 'back' | 'refresh' | 'dismiss' | 'closeWindow' | 'endAll' }
  | { method: 'visible'; shown: boolean }
  | { method: 'area'; dock?: Dock }
  | { method: 'act'; action: UserAction }
  | { method: 'android'; request: DisplayRequest }
  | { method: 'read'; reader: Reader };
type Incoming = { request: Request; sequence?: number; instance: string };
type Response =
  | { event: 'snapshot'; epoch: string; state: Snapshot; scope: string; local: boolean; native: boolean }
  | { event: 'layout'; epoch: string; state: Omit<Snapshot, 'host'> }
  | { event: 'reply'; instance: string; sequence: number; error?: string; value?: unknown }
  | { event: 'closed' };

const channelName = (id: string) => 'remoteai.android-display.window.' + id;

/** A per-window random rendezvous name. No session IDs, credentials or media in the URL.
 * BroadcastChannel uses structured clone, preserving exact compressed bytes across WebViews. */
export class HostChannel {
  private readonly channel: BroadcastChannel;
  readonly epoch = randomUUID();
  constructor(id: string, handle: (request: Request) => Promise<unknown>) {
    this.channel = new BroadcastChannel(channelName(id));
    this.channel.onmessage = ({ data: { request, sequence, instance } }: MessageEvent<Incoming>) => {
      if (!request) return;
      void handle(request).then(value => {
        if (sequence) this.send({ event: 'reply', instance, value, sequence });
      }, reason => {
        if (!sequence) return;
        const message = reason instanceof Error ? reason.message : String(reason);
        const error = message.startsWith('client.androidDisplay.') ? message : failure().message;
        this.send({ event: 'reply', instance, error, sequence });
      });
    };
  }
  send(message: Response) { this.channel.postMessage(message); }
  close() {
    this.send({ event: 'closed' });
    this.channel.onmessage = null;
    this.channel.close();
    this.send = () => undefined;
  }
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

/** Only a detached page connects to this port. The authenticated host client stays in the opener. */
export class GuestPort implements Port {
  private readonly instance = randomUUID();
  private readonly listeners = new Set<() => void>();
  private state = initialSnapshot();
  private channel?: BroadcastChannel;
  private sequence = 0;
  private pending = new Map<number, Pending>();
  private local = false;
  native = false;
  scope = '';
  epoch = '';

  constructor(readonly id: string, private raw?: AndroidClient['read']) {}

  snapshot = () => this.state;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => { this.listeners.delete(notify); };
  };

  private update(state: Snapshot) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }

  private send(request: Request, sequence?: number) {
    this.channel?.postMessage({ request, sequence, instance: this.instance } satisfies Incoming);
  }

  private clear() {
    this.pending.forEach(task => task.reject(failure('dockOffline')));
    this.pending.clear();
  }

  private request<T>(request: Request): Promise<T> {
    if (!this.channel) return Promise.reject(failure('dockOffline'));
    return new Promise<T>((resolve, reject) => {
      const sequence = ++this.sequence;
      const timer = window.setTimeout(() => {
        this.pending.delete(sequence);
        reject(failure('dockOffline'));
      }, request.method === 'read' ? 12_000 : 30_000);
      this.pending.set(sequence, {
        resolve: value => { window.clearTimeout(timer); resolve(value as T); },
        reject: reason => { window.clearTimeout(timer); reject(reason); },
      });
      this.send(request, sequence);
    });
  }

  connect() {
    const bus = new BroadcastChannel(channelName(this.id));
    this.channel = bus;
    const hello = () => this.send({ method: 'hello' });
    const retry = window.setInterval(hello, 250);
    const timeout = window.setTimeout(() => {
      window.clearInterval(retry);
      this.update({ ...this.state, failure: 'dockOffline', loading: false });
    }, 12_000);
    const stop = () => { window.clearInterval(retry); window.clearTimeout(timeout); };
    bus.onmessage = ({ data }: MessageEvent<Response>) => {
      if (data.event === 'reply') {
        if (data.instance !== this.instance) return;
        const task = this.pending.get(data.sequence);
        this.pending.delete(data.sequence);
        if (data.error) task?.reject(new Error(data.error));
        else task?.resolve(data.value);
      } else if (data.event === 'snapshot') {
        stop();
        // A reloaded main WebView owns a fresh routing table. Remount the player
        // and report visibility and drop geometry to the new coordinator.
        if (this.epoch && this.epoch !== data.epoch) this.clear();
        this.epoch = data.epoch;
        this.scope = data.scope;
        this.native = data.native;
        this.local = data.local;
        this.update(data.state);
      } else if (data.event === 'layout' && data.epoch === this.epoch) {
        this.update({ ...data.state, host: this.state.host });
      } else if (data.event === 'closed' && !this.native) window.close();
    };
    const leave = () => this.send({ method: 'gone' });
    window.addEventListener('pagehide', leave);
    hello();
    return () => {
      stop();
      window.removeEventListener('pagehide', leave);
      bus.close();
      this.channel = undefined;
      this.clear();
    };
  }

  client: AndroidClient = {
    call: request => this.request({ method: 'android', request }),
    read: reader => this.local && this.raw ? this.raw(reader) : this.request({ method: 'read', reader }),
  };
  visible = (shown: boolean) => this.send({ method: 'visible', shown });
  area = (dock?: Dock) => this.send({ method: 'area', dock });
  refresh = () => this.send({ method: 'refresh' });
  act = (action: UserAction) => this.request<void>({ method: 'act', action });
  endAll = () => this.request<void>({ method: 'endAll' });
  back = () => this.send({ method: 'back' });
  dismiss = () => this.send({ method: 'dismiss' });
  closeWindow = () => this.send({ method: 'closeWindow' });
}
