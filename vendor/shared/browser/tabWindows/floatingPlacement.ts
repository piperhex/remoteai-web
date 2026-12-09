import { findWindowDrop, type TabDrop, type WindowDropTarget, type ScreenPoint } from './geometry';
import type { FloatingPointer } from './floatingPointer';
import type { BrowserPopup } from './popup';
import { positionBrowserPopup } from './placement';
import { dockPreview } from './dockPreview';
import { dragVisibility } from './dragVisibility';

interface Geometry {
  windows: WindowDropTarget[];
  source?: BrowserPopup;
  positions: Map<string, ScreenPoint>;
  anchor?: { origin: ScreenPoint; scale: number };
}

/** WebView2 client coordinates use the sender's DPI, even when the pointer is on another monitor. */
async function pointerDrop(pointer: FloatingPointer, popup: BrowserPopup, geometry: Geometry): Promise<TabDrop> {
  const drop = pointer.latest;
  const { view, client, scale } = pointer.sample;
  if (!geometry.anchor) return drop;
  const sender = geometry.windows.find(entry => entry.container?.ownerDocument.defaultView === view);
  const origin = view === popup.view ? await popup.nativeWindow?.innerPosition().catch(() => undefined)
    : geometry.positions.get(sender?.id ?? '');
  return origin ? { ...drop, physical: { x: origin.x + client.x * scale, y: origin.y + client.y * scale } } : drop;
}

/** Coalesce moves while native placement is in flight and flush the release before docking or closing. */
export function floatingPlacement(pointer: FloatingPointer, popup: BrowserPopup, geometry: Geometry) {
  const targets = geometry.windows.filter(entry => entry.id !== popup.id);
  const hit = (drop: TabDrop) => findWindowDrop(targets, geometry.source?.id ?? '', drop, geometry.positions);
  const preview = dockPreview(pointer.latest);
  const visibility = dragVisibility(popup);
  let destination: ReturnType<typeof hit>;
  const place = async (drop: TabDrop) => {
    const target = hit(drop);
    if (target) {
      destination = { ...target, insertion: preview.at(target.strip, target.clientX) ?? target.insertion };
      await visibility.cover(target.strip.ownerDocument.defaultView!);
      return;
    }
    destination = undefined;
    preview.clear();
    visibility.restoreSize();
    await positionBrowserPopup(popup, drop, geometry.source, geometry.anchor);
    await visibility.reveal();
  };
  let pending: Promise<void> | undefined;
  let next: Promise<TabDrop> | undefined;
  const drain = async () => {
    try {
      while (next) {
        const sample = next;
        next = undefined;
        await place(await sample);
      }
    } finally { pending = undefined; }
  };
  const update = (sample: Promise<TabDrop>) => {
    next = sample;
    return pending ??= drain();
  };
  const move = () => { void update(pointerDrop(pointer, popup, geometry)).catch(pointer.cancel); };
  return { move, async clear(restore: boolean) {
    preview.clear();
    if (restore && !popup.view.closed) {
      visibility.restoreSize();
      await visibility.reveal();
    }
  }, async finish(commit: boolean) {
    if (!commit) { next = undefined; await pending?.catch(() => {}); return; }
    await update(pointerDrop(pointer, popup, geometry));
    return destination;
  } };
}
