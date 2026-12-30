import type { Session } from '../protocol';
import { recall, save } from '../model';
import { MAIN, type Catalog, type Layout } from './types';

export const appKey = (serial: string, packageName: string) => JSON.stringify([serial, packageName]);
const key = (tab: Session) => appKey(tab.serial, tab.app.package);
const MAX_RECENT = 128;

/** A watched snapshot may arrive before the launch reply, or contain several restarts by another viewer. */
export function placements(previous: Session[], next: Session[], opening: ReadonlyMap<string, string>) {
  const old = new Map(previous.map(tab => [key(tab), tab.id]));
  const replacements: [string, string][] = [];
  const launches: [string, string][] = [];
  for (const tab of next) {
    const app = key(tab);
    const before = old.get(app);
    const window = opening.get(app);
    if (before && before !== tab.id) replacements.push([before, tab.id]);
    if (!before && window && window !== MAIN) launches.push([tab.id, window]);
  }
  const [replace, ...remaining] = replacements;
  return { replace, replacements: remaining, launches };
}

function previous(scope: string) {
  try {
    const value: unknown = JSON.parse(recall(scope + '/order'));
    if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  } catch { /* The first launch has no saved ordering. */ }
  return [];
}

/** Restore order by device and package, never by a stale session token. */
export function catalog(scope: string, sessions: Session[], replace?: [string, string]): Catalog {
  const saved = previous(scope);
  const order = new Map(saved.map((item, index) => [item, index]));
  const rank = (tab: Session) => order.get(key(tab)) ?? saved.length;
  const ordered = [...sessions].sort((a, b) => rank(a) - rank(b));
  const selected = recall(scope + '/selected');
  const active = recall(scope + '/active');
  const current = sessions.find(item => item.id === selected) ?? sessions.find(item => key(item) === active);
  return { ids: ordered.map(item => item.id), live: sessions.filter(item => item.connected).map(item => item.id),
    selected: current?.id, replace };
}

export function remember(scope: string, layout: Layout, sessions: Session[]) {
  const keys = new Map(sessions.map(tab => [tab.id, key(tab)]));
  const items = layout.windows.flatMap(view => view.tabs.flatMap(id => keys.get(id) ?? []));
  if (!items.length) return;
  // A fresh host starts empty. Keep recently closed slots while the user reopens
  // apps one by one. This is only a ranking, never a list of apps to launch.
  const present = new Set(items);
  const saved = previous(scope);
  let cursor = 0;
  let unused = 0;
  const next: string[] = [];
  for (const item of saved) {
    if (present.has(item) && cursor < items.length) next.push(items[cursor++]);
    else if (!present.has(item) && unused++ < MAX_RECENT) next.push(item);
  }
  next.push(...items.slice(cursor));
  save(scope + '/order', JSON.stringify(next));
  const selected = layout.windows[0].selected;
  if (selected) {
    save(scope + '/selected', selected);
    save(scope + '/active', keys.get(selected) ?? '');
  }
}
