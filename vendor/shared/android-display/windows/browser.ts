import { randomUUID } from '../../crypto/randomUUID';
import { dragVisibility } from '../../browser/tabWindows/dragVisibility';
import { recall, save } from '../model';
import { DETACH_MARGIN } from './tabPreview';
import { failure, initialLayout, MAIN, NEW, owner, type Action, type Catalog, type Dock, type Driver, type Hit,
  type Grab, type Layout, type Motion, type Transfer, type WindowState } from './types';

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

function placeTabs(layout: Layout, { ids, replace, replacements = [], launches = [] }: Catalog) {
  for (const [old, next] of replace ? [replace, ...replacements] : replacements) {
    const view = owner(layout, old);
    if (!view || ids.includes(old) || !ids.includes(next) || owner(layout, next)) continue;
    view.tabs[view.tabs.indexOf(old)] = next;
    if (view.selected === old) view.selected = next;
  }
  for (const [id, target] of launches) {
    const view = layout.windows.find(item => item.id === target);
    if (view?.tabs.length && ids.includes(id) && !owner(layout, id)) view.tabs.push(id);
  }
}

function sync(layout: Layout, catalog: Catalog, live: Set<string>) {
  const { ids, selected } = catalog;
  const first = !layout.windows.some(w => w.tabs.length);
  if (layout.drag && !live.has(layout.drag.id)) layout.drag = null;
  const plan = layout.pending;
  if (plan && (!live.has(plan.active) || plan.ids.some(id => !ids.includes(id)))) layout.pending = null;
  placeTabs(layout, catalog);
  for (const view of layout.windows) {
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

function insets(view: Window) {
  const frame = Math.max(0, (view.outerWidth - view.innerWidth) / 2);
  return { frame, title: Math.max(0, view.outerHeight - view.innerHeight - frame) };
}

function anchor(source: Window, point: Grab, grab?: Grab) {
  const { frame, title } = insets(source);
  return { x: point.x - frame - 8 - (grab?.x ?? 0), y: point.y - title - 6 - (grab?.y ?? 0) };
}

/** The browser may constrain placement. A refused move must never strand a display. */
function followPopup(id: string, view: Window) {
  const visibility = dragVisibility({ id, view });
  const original = { x: view.screenX, y: view.screenY };
  return {
    id,
    bounds: [original.x, original.y, view.innerWidth, view.innerHeight],
    async update(point?: Grab, target?: Window) {
      if (target) return visibility.cover(target);
      visibility.restoreSize();
      const { x, y } = point ?? original;
      view.moveTo(Math.round(x), Math.round(y));
      await visibility.reveal();
    },
  };
}

function hitTest(actor: string, action: Motion, docks: Dock[], floating?: string | null): Hit | undefined {
  const { x, y } = screenPoint(actor, action, docks);
  const inside = (dock: Dock) => {
    if (dock.window === floating) return false;
    const margin = dock.window === actor ? DETACH_MARGIN : 6;
    const left = x - dock.screenX - dock.left;
    const top = y - dock.screenY - dock.top;
    return left >= -margin && top >= -margin && left <= dock.width + margin && top <= dock.height + margin;
  };
  const match = docks.find(d => d.window === actor && inside(d)) ?? docks.find(inside);
  if (!match) return;
  const within = Math.round(x - match.screenX - match.left);
  const grab = Math.round(action.point.grab?.x ?? 0);
  const slot = match.window === actor ? action.point.slot : undefined;
  const index = slot ?? match.centers.filter(center => center <= match.left + within - grab).length;
  return { target: match.window, x: within, grab, index };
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
  if ([layout.drag?.source, layout.drag?.floating, layout.drag?.hit?.target].includes(lost.id)) layout.drag = null;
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
  private following?: ReturnType<typeof followPopup>;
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
    const left = point?.x ?? x ?? source.screenX + 52;
    const top = point?.y ?? y ?? source.screenY + 52;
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
      if (view.tabs.length) {
        const bounds = this.following?.id === view.id ? this.following.bounds
          : [popup.screenX, popup.screenY, popup.innerWidth, popup.innerHeight];
        save(this.slot(view.number), bounds.join(','));
      }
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
        const { frame, title } = insets(view);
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
    let floating = layout.drag?.floating ?? null;
    const hit = hitTest(actor.id, action, docks, floating);
    const reuse = actor.id !== MAIN && actor.tabs.length === 1;
    if (!action.drop) {
      if (!hit && !floating) floating = reuse ? actor.id : nextWindow(layout).id;
      layout.drag = { source: actor.id, id: action.id, token: action.token, hit: hit ?? null, floating };
      return;
    }
    layout.drag = null;
    // A quick release can move a single-tab popup before its first animation frame.
    if (!hit && reuse) return actor.id;
    const target = hit?.target ?? floating ?? NEW;
    move(layout, actor, { kind: 'move', id: action.id, target, index: hit?.index, all: false }, this.live);
  }

  private async follow(next: Layout, id: string, action: Action, cursor?: Grab) {
    const popup = this.popups.get(id);
    if (!popup || popup.closed) { this.following = undefined; return; }
    if (next.drag && action.kind !== 'drag') return;
    // Keep a single-tab source behind the dock until the destination paints.
    // On rollback the same follower restores its pre-drag size and position.
    const handoff = next.pending?.source === id ? next.pending.target : undefined;
    const target = next.drag?.hit?.target ?? handoff;
    const dock = target === MAIN ? window : this.popups.get(target ?? '');
    try {
      this.following ??= followPopup(id, popup);
      const point = action.kind === 'drag' && cursor && !target ? anchor(popup, cursor, action.point.grab) : undefined;
      await this.following.update(point, dock);
    } catch { /* Window movement is optional in a web browser. */ }
    finally { if (!next.drag && !handoff) this.following = undefined; }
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
        this.requireOpen(layout.drag?.floating ?? undefined);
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
    const reused = this.reduce(next, entry(next, actor), action, areas);
    next.windows = next.windows.filter(w => w.id === MAIN || w.tabs.length
      || w.id === next.pending?.target || w.id === next.drag?.floating);
    const added = next.windows.find(w => !this.layout.windows.some(old => old.id === w.id));
    const cursor = action.kind === 'drag' ? screenPoint(actor, action, areas) : undefined;
    if (added) {
      const source = this.popups.get(actor) ?? window;
      const point = action.kind === 'drag' && cursor ? anchor(source, cursor, action.point.grab) : undefined;
      this.popup(actor, added, point);
    }
    const drag = this.layout.drag;
    // Escape may arrive from a focused preview. A reused single-tab window
    // already restores its own focus when the follower reveals it.
    const back = action.kind === 'cancel' && drag && drag.source !== drag.floating
      && (actor === drag.floating || actor === drag.hit?.target) ? drag.source : undefined;
    for (const view of this.layout.windows) if (!next.windows.some(w => w.id === view.id)) this.remove(view);
    const floating = next.drag?.floating ?? drag?.floating ?? reused ?? this.following?.id;
    if (floating) await this.follow(next, floating, action, cursor);
    this.layout = next;
    const focus = next.pending?.target ?? (action.kind === 'select' ? owner(next, action.id)?.id : back);
    if (focus && focus !== actor) {
      const target = focus === MAIN ? window : this.popups.get(focus);
      if (target?.closed) this.onLost?.(focus);
      else {
        try { target?.focus(); } catch { /* A blocked focus request must not block the layout update. */ }
      }
    }
    return next;
  };
}
