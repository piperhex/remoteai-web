import { isDesktopApp } from '../platform/localBackend';

const KEY = 'remoteai:pending-installer-prompts';
const listeners = new Set<() => void>();
function storage() { return isDesktopApp ? localStorage : sessionStorage; }
function load(): Set<string> {
  try {
    const ids: unknown = JSON.parse(storage().getItem(KEY) || '[]');
    if (Array.isArray(ids)) return new Set(ids.filter((id): id is string => typeof id === 'string'));
  } catch { /* Storage may be unavailable. */ }
  return new Set();
}

const pending = load();
function save() {
  try { storage().setItem(KEY, JSON.stringify([...pending])); } catch { /* Keep in-memory prompts available. */ }
  listeners.forEach(listener => listener());
}
export const hasInstallerPrompt = (id: string) => pending.has(id);
export function requestInstallerPrompt(id: string, knownIds: Set<string>) {
  for (const previous of pending) if (!knownIds.has(previous)) pending.delete(previous);
  pending.add(id);
  save();
}
export function dismissInstallerPrompt(id: string) {
  pending.delete(id);
  save();
}
export function subscribeInstallerPrompts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
