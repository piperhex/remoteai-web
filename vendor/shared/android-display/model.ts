import type { AndroidApp, DisplayConfig, Session, Size } from './protocol';
import type { MessageKey, TranslationValues } from '../localization/messages';
import { t } from '../localization/browserClient';

export const DEFAULT_CONFIG: DisplayConfig = {
  width: 720, height: 1280, dpi: 300, fps: 60, bitrate: 6_000_000, fit: false, codec: 'h264',
};
export type Filter = 'all' | 'favorites' | 'recent' | 'running';
type TextKey = MessageKey extends infer K ? K extends `client.androidDisplay.${infer Id}` ? Id : never : never;

export const label = (key: TextKey, values?: TranslationValues) => t(`client.androidDisplay.${key}`, values);

const problems = ['adbMissing', 'adbFailed', 'connectFailed', 'pairFailed', 'invalid', 'unavailable', 'catalogFailed',
  'unsupported', 'startFailed', 'closed', 'disconnected', 'replaced', 'busy', 'decoder', 'update',
  'captureFailed', 'invalidApk', 'apkTooLarge', 'systemApp', 'installFailed', 'uninstallFailed',
  'packageUnknown', 'transferFailed', 'inputUnavailable', 'computerInputRequires'] as const;

export function problem(error: unknown, fallback: typeof problems[number] = 'unavailable') {
  // RPC adapters can serialize an Error with its name. Only accept exact, known error identifiers.
  const message = (error instanceof Error ? error.message : String(error)).replace(/^Error: /, '');
  return problems.find(key => message === 'client.androidDisplay.' + key) ?? fallback;
}

export interface Preferences { favorites: string[]; recent: string[] }
export function filterApps(apps: AndroidApp[], sessions: Session[], preferences: Preferences,
  selection: { query: string; filter: Filter }) {
  const { favorites, recent } = preferences;
  const query = selection.query.trim().toLocaleLowerCase();
  const running = new Set(sessions.map(item => item.app.package));
  const matched = apps.filter(app => {
    if (query && !(app.name + ' ' + app.package).toLocaleLowerCase().includes(query)) return false;
    if (selection.filter === 'favorites') return favorites.includes(app.package);
    if (selection.filter === 'running') return running.has(app.package);
    if (selection.filter === 'recent') return recent.includes(app.package);
    return true;
  });
  if (selection.filter === 'recent') matched.sort((a, b) => recent.indexOf(a.package) - recent.indexOf(b.package));
  return matched;
}

export function oriented(config: DisplayConfig, landscape: boolean): DisplayConfig {
  // Swapping equal sides leaves a custom square display unchanged.
  if (config.width === config.height) return { ...config, ...adaptiveSize(landscape, config, 1) };
  if (landscape === (config.width > config.height)) return config;
  return { ...config, width: config.height, height: config.width };
}

export function needsRestart(old: DisplayConfig, next: DisplayConfig) {
  return old.dpi !== next.dpi || old.fps !== next.fps || old.bitrate !== next.bitrate
    || !!old.computerInput !== !!next.computerInput;
}

export function scaledSize(source: Size, space: Size, zoom: number) {
  const fit = Math.min(space.width / source.width, space.height / source.height);
  const factor = zoom || Math.max(0, fit);
  return { width: Math.round(source.width * factor), height: Math.round(source.height * factor) };
}

/** Keep orientation stable and align both dimensions to encoder-friendly multiples of eight. */
export function adaptiveSize(landscape: boolean, space: Size, density: number) {
  const bounds = landscape ? { width: space.height, height: space.width } : space;
  const size = scaledSize(DEFAULT_CONFIG, bounds, 0);
  const short = Math.max(320, Math.min(1440, Math.min(size.width, size.height) * density));
  const long = Math.round(short * 16 / 9 / 8) * 8;
  const aligned = Math.round(short / 8) * 8;
  return landscape ? { width: long, height: aligned } : { width: aligned, height: long };
}

export function selectedAfterClose(sessions: Session[], selected: string, closed: string) {
  if (selected !== closed) return selected;
  const index = sessions.findIndex(session => session.id === closed);
  const neighbors = [...sessions.slice(index + 1), ...sessions.slice(0, Math.max(0, index)).reverse()];
  // A lost display can still be restarted, but prefer a live app if one is available.
  return (neighbors.find(tab => tab.connected) ?? neighbors[0])?.id ?? '';
}

export const storageKey = (key: string) => 'remoteai.android-display.' + key;

export function recall(key: string): string {
  try { return localStorage.getItem(storageKey(key)) ?? ''; }
  catch { return ''; }
}

export function save(key: string, value: string) {
  try { localStorage.setItem(storageKey(key), value); }
  catch { /* Session state is still owned by the host when browser storage is disabled. */ }
}

export function preferences(key: string): Preferences {
  try {
    const value: Preferences = JSON.parse(recall(key));
    if (Array.isArray(value.favorites) && Array.isArray(value.recent)) return value;
  } catch { /* New device. */ }
  return { favorites: [], recent: [] };
}
