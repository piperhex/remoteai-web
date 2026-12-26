import { randomUUID } from '../../crypto/randomUUID';
import { recall, save } from '../model';
import { failure, initialLayout, MAIN, NEW, owner, type Action, type Catalog, type Dock, type Driver, type Hit,
  type Layout, type Motion, type Transfer, type WindowState } from './types';

function entry(layout: Layout, id: string) {
  const result = layout.windows.find(w => w.id === id);
  if (!result) throw failure();
  return result;
}

function repair(view: WindowState, live: Set<string>, remaining: string[]) {
  const index = view.tabs.indexOf(view.selected ?? '');
  view.tabs = remaining;
  if (view.selected && remaining.includes(view.selected)) return;
  const adjacent = [...remaining.slice(Math.max(index, 0)), ...remaining.slice(0, Math.max(index, 0)).reverse()];
  view.selected = adjacent.find(id => live.has(id)) ?? adjacent[0] ?? null;
}

function sync(layout: Layout, catalog: Catalog, live: Set<string>) {
  const { replace, ids, selected } = catalog;
  const first = !layout.windows.some(w => w.tabs.length);
  if (layout.drag && !live.has(layout.drag.id)) layout.drag = null;
  const plan = layout.pending;
  if (plan && (!live.has(plan.active) || plan.ids.some(id => !ids.includes(id)))) layout.pending = null;
  for (const view of layout.windows) {
    if (replace && !owner(layout, replace[1])) {
      view.tabs = view.tabs.map(id => id === replace[0] ? replace[1] : id);
      if (view.selected === replace[0]) view.selected = replace[1];
    }
    repair(view, live, view.tabs.filter(id => ids.includes(id)));
  }
  // Retire the drag before pruning a destination emptied by the host.
  const hovered = layout.drag?.hit?.target;
  if (hovered && hovered !== MAIN && !entry(layout, hovered).tabs.length) layout.drag = null;
  const main = layout.windows[0];
  let at = main.tabs.length;
  for (const id of [...ids].reverse()) {
    const index = main.tabs.indexOf(id);
    if (index >= 0) at = index;
    else if (!owner(layout, id)) main.tabs.splice(at, 0, id);
  }
  if (first) main.selected = selected && ids.includes(selected) ? selected : main.tabs[0] ?? null;
  repair(main, live, main.tabs);
}

function insert(layout: Layout, plan: Transfer, live: Set<string>) {
  const from = entry(layout, plan.source);
  const to = entry(layout, plan.target);
  repair(from, live, from.tabs.filter(id => !plan.ids.includes(id)));
  to.tabs.splice(plan.index, 0, ...plan.ids);
  to.selected = plan.active;
  layout.pending = null;
}

function screenPoint(actor: string, action: Motion, docks: Dock[]) {
  const from = docks.find(dock => dock.window === actor);
  if (!from) throw failure();
  const x = from.screenX + action.point.x;
  const y = from.screenY + action.point.y;
  return { x, y };
}

function hitTest(actor: string, action: Motion, docks: Dock[]): Hit | undefined {
  const { x, y } = screenPoint(actor, action, docks);
  const inside = (dock: Dock) => {
    const margin = dock.window === actor ? 18 : 6;
    const left = x - dock.screenX - dock.left;
    const top = y - dock.screenY - dock.top;
    return left >= -margin && top >= -margin && left <= dock.width + margin && top <= dock.height + margin;
  };
  const match = docks.find(d => d.window === actor && inside(d)) ?? docks.find(inside);
  if (!match) return;
  const within = x - match.screenX - match.left;
  const margin = Math.min(22, match.width / 8);
  const edge = within < margin || match.width - within < margin ? Math.round(within) : null;
  return { target: match.window, edge, index: match.centers.filter(c => c < x - match.screenX).length };
}

function nextWindow(layout: Layout) {
  let number = 1;
  while (layout.windows.some(view => view.number === number)) number++;
  const view: WindowState = { id: randomUUID(), tabs: [], selected: null, number, pinned: false };
  layout.windows.push(view);
  return view;
}

function move(layout: Layout, source: WindowState, request: Extract<Action, { kind: 'move' }>, live: Set<string>) {
  const { id, target, index, all } = request;
  const previous = source.tabs.indexOf(id);
  if (previous < 0 || layout.drag || layout.pending || (all && target !== MAIN)) throw failure();
  if (source.id === target) {
    const slot = index ?? previous;
    source.tabs.splice(previous, 1);
    source.tabs.splice(slot - Number(slot > previous), 0, id);
    source.selected = id;
    return;
  }
  const next = target === NEW ? nextWindow(layout) : entry(layout, target);
  const ids = all ? [...source.tabs] : [id];
  const active = live.has(id) ? id : ids.find(tab => live.has(tab)) ?? id;
  const plan = { source: source.id, target: next.id, token: randomUUID(), active, ids,
    index: index ?? next.tabs.length };
  if (live.has(active)) layout.pending = plan;
  else if (target === MAIN) insert(layout, plan, live);
  else throw failure();
}

function lose(layout: Layout, lost: WindowState) {
  if (lost.id === MAIN) throw failure();
  if ([layout.pending?.target, layout.pending?.source].includes(lost.id)) layout.pending = null;
  if ([layout.drag?.source, layout.drag?.hit?.target].includes(lost.id)) layout.drag = null;
  const main = layout.windows[0];
  if (!main.tabs.length) main.selected = lost.selected;
  main.tabs.push(...lost.tabs.splice(0));
}

/** Browser coordinates are estimates. Menus remain available when the browser hides
 * window positions, restricts focus or blocks pop-ups. Native uses the Rust driver. */
export class BrowserDriver implements Driver {
  readonly native = false;
  readonly local = false;
  private layout = initialLayout();
  private live = new Set<string>();
  private popups = new Map<string, Window>();
  private slot = (number: number) => 'window/' + number;
  private onLost?: (id: string) => void;

  constructor(private url: string, public openMain: () => void) {}
  focusMain = () => window.focus();

  listen: Driver['listen'] = ({ lost }) => {
    this.onLost = lost;
    const leave = () => this.popups.forEach(view => view.close());
    window.addEventListener('pagehide', leave);
    return () => { this.onLost = undefined; window.removeEventListener('pagehide', leave); };
  };

  private popup(actor: string, view: WindowState, point?: { x: number; y: number }) {
    const url = new URL(this.url, location.href);
    if (url.origin !== location.origin) throw failure();
    url.hash = 'android-display/' + view.id;
    const source = this.popups.get(actor) ?? window;
    const saved = recall(this.slot(view.number)).split(',').map(Number);
    const [x, y, width, height] = saved.length === 4 && saved.every(Number.isFinite) ? saved : [];
    const left = point ? point.x - 75 : x ?? source.screenX + 52;
    const top = point ? point.y - 50 : y ?? source.screenY + 52;
    const size = 'width=' + (width || 680) + ',height=' + (height || 760);
    const features = 'popup,resizable=yes,left=' + Math.round(left) + ',top=' + Math.round(top) + ',' + size;
    const popup = source.open(url, '_blank', features);
    if (!popup) throw failure('popupBlocked');
    this.popups.set(view.id, popup);
  }

  private remove(view: WindowState) {
    const popup = this.popups.get(view.id);
    this.popups.delete(view.id);
    if (!popup || popup.closed) return;
    try {
      save(this.slot(view.number), [popup.screenX, popup.screenY, popup.innerWidth, popup.innerHeight].join(','));
    } catch { /* A navigated popup can no longer report its bounds to this origin. */ }
    finally { popup.close(); }
  }

  private areas(docks: Dock[]) {
    // Moving a browser window does not dispatch resize. Sample only during
    // active pointer gestures, including the final drop.
    return docks.flatMap(dock => {
      const view = dock.window === MAIN ? window : this.popups.get(dock.window);
      if (!view || view.closed) return [];
      try {
        const frame = Math.max(0, (view.outerWidth - view.innerWidth) / 2);
        const title = Math.max(0, view.outerHeight - view.innerHeight - frame);
        return [{ ...dock, screenX: view.screenX + frame, screenY: view.screenY + title }];
      } catch { return []; }
    });
  }

  // pagehide and a gesture or frame acknowledgement can arrive on different
  // channels. A closed destination is never free desktop space or a valid viewer.
  private requireOpen(id?: string) {
    if (!id || !this.popups.get(id)?.closed) return;
    this.onLost?.(id);
    throw failure();
  }

  private track(layout: Layout, actor: WindowState, action: Motion, docks: Dock[]) {
    if (layout.pending || !actor.tabs.includes(action.id) || !this.live.has(action.id)) throw failure();
    if (layout.drag && (layout.drag.token !== action.token || layout.drag.id !== action.id)) throw failure();
    const hovered = layout.drag?.hit?.target;
    if (hovered && !docks.some(dock => dock.window === hovered)) throw failure();
    const hit = hitTest(actor.id, action, docks);
    if (!action.drop) {
      layout.drag = { source: actor.id, id: action.id, token: action.token, hit: hit ?? null, floating: null };
      return;
    }
    layout.drag = null;
    if (!hit && actor.id !== MAIN && actor.tabs.length === 1) {
      const point = screenPoint(actor.id, action, docks);
      this.popups.get(actor.id)?.moveTo(point.x - 75, point.y - 50);
      return;
    }
    move(layout, actor, { kind: 'move', id: action.id, target: hit?.target ?? NEW, index: hit?.index, all: false },
      this.live);
  }

  private reduce(layout: Layout, source: WindowState, action: Action, docks: Dock[]) {
    switch (action.kind) {
      case 'sync':
        this.live = new Set(action.catalog.live);
        return sync(layout, action.catalog, this.live);
      case 'select': {
        const view = owner(layout, action.id);
        if (!view || layout.drag || layout.pending || (source.id !== MAIN && view !== source)) throw failure();
        view.selected = action.id;
        return;
      }
      case 'drag':
        this.requireOpen(source.id);
        this.requireOpen(layout.drag?.hit?.target);
        return this.track(layout, source, action, docks);
      case 'move':
        this.requireOpen(source.id);
        this.requireOpen(action.target);
        return move(layout, source, action, this.live);
      case 'frame':
        if (layout.pending?.token !== action.token || layout.pending.target !== source.id) throw failure();
        this.requireOpen(source.id);
        this.requireOpen(layout.pending.source);
        return insert(layout, layout.pending, this.live);
      case 'cancel':
        if (layout.drag?.token === action.token) layout.drag = null;
        else if (layout.pending?.token === action.token) layout.pending = null;
        else throw failure();
        return;
      case 'lost': return lose(layout, source);
      case 'fullscreen':
      case 'pin': throw failure();
    }
  }

  run: Driver['run'] = async (actor, action, docks) => {
    if (action.kind === 'bind' || action.kind === 'unbind' || action.kind === 'inspect') return this.layout;
    const next = structuredClone(this.layout);
    if (action.kind === 'sync') {
      // Some browsers skip pagehide on a hard close. Reconcile using the normal
      // host refresh, without a separate background timer per window.
      for (const [id, view] of this.popups) if (view.closed) lose(next, entry(next, id));
    }
    const areas = action.kind === 'drag' ? this.areas(docks) : docks;
    this.reduce(next, entry(next, actor), action, areas);
    next.windows = next.windows.filter(w => w.id === MAIN || w.tabs.length || w.id === next.pending?.target);
    const added = next.windows.find(w => !this.layout.windows.some(old => old.id === w.id));
    if (added) this.popup(actor, added, action.kind === 'drag' ? screenPoint(actor, action, areas) : undefined);
    for (const view of this.layout.windows) if (!next.windows.some(w => w.id === view.id)) this.remove(view);
    this.layout = next;
    const focus = next.pending?.target ?? (action.kind === 'select' ? owner(next, action.id)?.id : undefined);
    if (focus && focus !== actor) {
      const target = focus === MAIN ? window : this.popups.get(focus);
      if (target?.closed) this.onLost?.(focus);
      else target?.focus();
    }
    return next;
  };
}
