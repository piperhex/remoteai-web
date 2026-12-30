import { useEffect, useState, type CSSProperties } from 'react';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';

type CloseWatcher = EventTarget & { destroy(): void };

/** Some mobile keyboards cover fixed elements without resizing the layout viewport. */
export function useLoginKeyboardInset(active: boolean) {
  const [style, setStyle] = useState<CSSProperties>();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => {
      const bottom = window.innerHeight - viewport.height - viewport.offsetTop;
      setStyle(bottom > 0 && viewport.scale === 1 ? { bottom, maxHeight: viewport.height } : undefined);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [active]);
  return active ? style : undefined;
}

/** Let Android's Back gesture dismiss a phone sheet without adding browser history entries. */
export function useLoginSheet(open: boolean, onClose: () => void) {
  const desktop = useDesktopLayout();
  useEffect(() => {
    if (!open || desktop) return;
    const { CloseWatcher } = window as Window & { CloseWatcher?: new () => CloseWatcher };
    if (CloseWatcher) {
      const watcher = new CloseWatcher();
      watcher.addEventListener('close', onClose);
      return () => watcher.destroy();
    }
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing) onClose();
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [desktop, open, onClose]);
  return desktop;
}
