import { useEffect, useState } from 'react';

export interface DiscoveryPins<Page extends string> {
  pinned: readonly Page[];
  toggle: (page: Page) => void;
}

interface Preferences<Page extends string> {
  key: string;
  defaults: readonly Page[];
  accepts: (page: string) => page is Page;
}

function readPins<Page extends string>({ key, defaults, accepts }: Preferences<Page>) {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(saved)) return [...new Set(saved.filter(accepts))];
  } catch { /* Use the host defaults when storage is unavailable. */ }
  return defaults;
}

export function useDiscoveryPins<Page extends string>(preferences: Preferences<Page>): DiscoveryPins<Page> {
  const [pinned, setPinned] = useState(() => readPins(preferences));
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === preferences.key || event.key === null) setPinned(readPins(preferences));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [preferences]);

  const toggle = (page: Page) => {
    const next = pinned.includes(page) ? pinned.filter(item => item !== page) : [...pinned, page];
    setPinned(next);
    try { localStorage.setItem(preferences.key, JSON.stringify(next)); }
    catch { /* Keep shortcuts usable in this window. */ }
  };
  return { pinned, toggle };
}
