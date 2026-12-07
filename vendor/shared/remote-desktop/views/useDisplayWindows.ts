import { useCallback, useEffect, useRef, useState } from 'react';
import type { DesktopDisplaySession } from '../displaySession';
import type { WindowCapture } from '../windowSession';
import { openDisplayPopup } from './displayPopup';

interface DisplayWindow {
  id: string;
  view: Window;
  capture: WindowCapture;
}

export function useDisplayWindows() {
  const [windows, setWindows] = useState<DisplayWindow[]>([]);
  const [error, setError] = useState(false);
  const slots = useRef(new Map<string, { dispose?: () => void }>());
  const restore = useCallback((id: string) => {
    const slot = slots.current.get(id);
    if (!slot) return;
    slots.current.delete(id);
    slot.dispose?.();
    setWindows(current => current.filter(item => item.id !== id));
  }, []);
  useEffect(() => {
    const closeAll = () => {
      const opened = [...slots.current.values()];
      slots.current.clear();
      for (const slot of opened) slot.dispose?.();
    };
    window.addEventListener('pagehide', closeAll);
    return () => { window.removeEventListener('pagehide', closeAll); closeAll(); };
  }, []);

  const open = async (owner: DesktopDisplaySession, id: string, title: string, initiallyMuted: boolean) => {
    if (slots.current.has(id)) return;
    const entry = owner.displayWindow(id);
    if (!entry) return;
    const slot: { dispose?: () => void } = {};
    slots.current.set(id, slot); setError(false);
    try {
      const popup = await openDisplayPopup(title);
      if (slots.current.get(id) !== slot || owner.displayWindow(id) !== entry) {
        popup.dispose();
        if (slots.current.get(id) === slot) restore(id);
        return;
      }
      const close = () => restore(id);
      popup.view.addEventListener('pagehide', close, { once: true });
      // Native titlebar closes can destroy a WebView without delivering a DOM unload event.
      const timer = window.setInterval(() => { if (popup.view.closed) close(); }, 400);
      slot.dispose = () => {
        clearInterval(timer); popup.view.removeEventListener('pagehide', close); popup.dispose();
      };
      setWindows(current => [...current, { id, view: popup.view, capture: { owner, entry, close, initiallyMuted } }]);
    } catch {
      if (slots.current.get(id) === slot) { slots.current.delete(id); setError(true); }
    }
  };
  return { windows, open, restore, error };
}
