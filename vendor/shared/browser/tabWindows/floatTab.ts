import { getCurrentWindow } from '@tauri-apps/api/window';
import { isDesktopApp } from '../../platform/localBackend';
import type { ScreenPoint, WindowDropTarget } from './geometry';
import type { FloatingPointer } from './floatingPointer';
import { floatingPlacement } from './floatingPlacement';
import { openBrowserPopup, type BrowserPopup } from './popup';
import { positionBrowserPopup } from './placement';

interface Options {
  title: string;
  source?: BrowserPopup;
  reuse: boolean;
  windows: WindowDropTarget[];
  origins?: Promise<ReadonlyMap<string, ScreenPoint>>;
  moveTab: (target: string, opened?: BrowserPopup) => Promise<boolean>;
  reorder: (target: string, after: boolean) => void;
}

export async function floatTab(pointer: FloatingPointer, options: Options) {
  const { source, reuse, windows } = options;
  const initial = pointer.latest;
  const sourceId = source?.id ?? '';
  const view = source?.view ?? window;
  const oldPosition = { x: view.screenX, y: view.screenY };
  const scale = view.devicePixelRatio;
  const originQuery = isDesktopApp ? (source?.nativeWindow ?? getCurrentWindow()).innerPosition() : undefined;
  // Opening must happen in the activation handler, before awaiting geometry or a native transfer.
  const popup = reuse && source ? source : await openBrowserPopup(initial, options.title, source);
  let adopted = reuse;
  let transferred = false;
  let placement: ReturnType<typeof floatingPlacement> | undefined;
  try {
    if (!reuse) pointer.watch(popup.view);
    const [origins, origin] = await Promise.all([options.origins, originQuery]);
    const anchor = origin && { origin, scale };
    const positions = new Map(origins);
    if (origin) positions.set(sourceId, origin);
    placement = floatingPlacement(pointer, popup, { source, windows, anchor, positions });
    if (!pointer.ended) {
      if (!reuse && !await options.moveTab(popup.id, popup)) return;
      adopted = true;
      pointer.onMove(placement.move);
      placement.move();
    }
    const commit = await pointer.released;
    const hit = await placement.finish(commit);
    if (!commit && reuse) {
      if (anchor) await positionBrowserPopup(popup, { ...initial, physical: origin, grab: { x: 0, y: 0 } }, source, anchor);
      else popup.view.moveTo(oldPosition.x, oldPosition.y);
      return;
    }
    const destination = commit ? hit?.id ?? popup.id : sourceId;
    if (!await options.moveTab(destination, !adopted && destination === popup.id ? popup : undefined)) return;
    adopted ||= destination === popup.id;
    transferred = destination !== popup.id;
    if (commit && hit?.insertion) options.reorder(hit.insertion.id, hit.insertion.after);
    if (commit && destination === popup.id) popup.view.focus();
  } finally {
    await placement?.clear(adopted && !transferred);
    if (!adopted) popup.dispose();
  }
}
