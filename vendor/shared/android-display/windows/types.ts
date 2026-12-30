import type { AndroidClient, HostState } from '../protocol';

export const MAIN = 'main';
export const NEW = 'new';
export type Failure = 'moveFailed' | 'popupBlocked' | 'dockOffline' | 'dragUnavailable';
export const failure = (key: Failure = 'moveFailed') => new Error('client.androidDisplay.' + key);

export interface WindowState {
  id: string;
  number: number;
  tabs: string[];
  selected: string | null;
  pinned: boolean;
  fullscreen?: boolean;
}

export interface Transfer {
  token: string;
  source: string;
  target: string;
  active: string;
  ids: string[];
  index: number;
}

/** Coordinates in the receiving strip's CSS pixels, independent of window DPI. */
export interface Hit { target: string; index: number; x: number; grab: number }
export interface Drag {
  id: string;
  token: string;
  source: string;
  hit: Hit | null;
  floating: string | null;
}
export interface Layout {
  windows: WindowState[];
  drag: Drag | null;
  pending: Transfer | null;
}
export interface Dock {
  window: string;
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
  centers: number[];
  screenX: number;
  screenY: number;
}
export interface Grab { x: number; y: number }
export interface Point extends Grab { scale: number; mouse: boolean; grab?: Grab; slot?: number }
export interface Catalog {
  ids: string[];
  live: string[];
  selected?: string;
  replace?: [string, string];
  replacements?: [string, string][];
  launches?: [string, string][];
}
export interface Motion { kind: 'drag'; id: string; token: string; point: Point; drop: boolean }
export type UserAction =
  | { kind: 'select'; id: string }
  | { kind: 'move'; id: string; target: string; index?: number; all: boolean }
  | { kind: 'pin'; pinned: boolean }
  | { kind: 'fullscreen'; enabled: boolean }
  | { kind: 'cancel'; token: string; failed?: boolean }
  | { kind: 'frame'; token: string; binding: string }
  | Motion;
export type Action = UserAction
  | { kind: 'sync'; catalog: Catalog }
  | { kind: 'bind' | 'unbind'; id: string; binding: string }
  | { kind: 'inspect' | 'lost' };
export interface Driver {
  native: boolean;
  local: boolean;
  run: (actor: string, action: Action, docks: Dock[]) => Promise<Layout>;
  listen: (events: {
    lost: (id: string) => void;
    close: (id: string, prompt?: string) => void;
    change: () => void;
  }) => () => void;
  openMain: () => void;
  focusMain?: () => void;
}
export interface Snapshot {
  host: HostState;
  layout: Layout;
  loading: boolean;
  error?: string;
  failure?: Failure;
  closing?: string;
  reconnecting?: string;
}

export interface Port {
  id: string;
  scope: string;
  native: boolean;
  client: AndroidClient;
  snapshot: () => Snapshot;
  subscribe: (callback: () => void) => () => void;
  visible: (shown: boolean) => void;
  area: (dock?: Dock) => void;
  act: (action: UserAction) => Promise<void>;
  refresh: () => void;
  back: () => void;
  dismiss: () => void;
  closeWindow: () => void;
  endAll: () => Promise<void>;
}

export const initialLayout = (): Layout => ({
  windows: [{ id: MAIN, number: 0, tabs: [], selected: null, pinned: false }], pending: null, drag: null,
});
export const initialSnapshot = (): Snapshot => ({
  layout: initialLayout(), host: { sessions: [], devices: [] }, loading: true,
});

export function owner(layout: Layout, id: string) {
  return layout.windows.find(window => window.tabs.includes(id));
}

/** A transfer may prepare media in the target. Control still requires committed ownership. */
export function renderer(layout: Layout, id: string) {
  const { pending } = layout;
  if (pending?.active === id) return pending.target;
  const entry = owner(layout, id);
  if (pending && (pending.ids.includes(id) || pending.target === entry?.id)) return;
  if (entry?.selected === id) return entry.id;
}

export function join(layout: Layout, actor: string) {
  const window = layout.windows.find(item => item.id === actor);
  const incoming = layout.pending?.target === actor ? layout.pending : undefined;
  const outgoing = layout.pending?.source === actor ? layout.pending : undefined;
  const preview = layout.drag?.floating === actor && actor !== layout.drag.source ? layout.drag : undefined;
  const selected = incoming?.active ?? window?.selected;
  return { window, incoming, outgoing, preview, selected };
}
