import { browserTabDragLayout } from '../../provider-market/browserTabDragLayout';
import { scrollDraggedTabs } from '../../provider-market/browserTabDragScroll';
import type { TabDrop } from './geometry';

/** Only borrow the tab chrome. The page and its owning window stay alive until release. */
export function dockPreview(drop: TabDrop) {
  const tab = drop.strip.querySelector<HTMLElement>(`[data-path="${CSS.escape(drop.id)}"]`);
  const titlebar = drop.strip.closest<HTMLElement>('.pm-browser-titlebar');
  const grab = drop.grab.x - (titlebar ? parseFloat(getComputedStyle(titlebar).paddingLeft) : 0);
  let current: ReturnType<typeof previewInStrip> | undefined;
  const clear = () => { current?.remove(); current = undefined; };
  return { clear, at(bar: HTMLElement, x: number) {
    const strip = bar.querySelector<HTMLElement>('[role=tablist]');
    if (!strip || !tab) { clear(); return; }
    if (current?.strip !== strip) { clear(); current = previewInStrip(strip, tab, grab); }
    return current.move(x);
  } };
}

function previewInStrip(strip: HTMLElement, tab: HTMLElement, grab: number) {
  const copy = strip.ownerDocument.importNode(tab, true);
  copy.removeAttribute('style'); copy.removeAttribute('data-path'); copy.removeAttribute('data-overflow-tab');
  copy.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  copy.classList.add('active');
  copy.setAttribute('aria-hidden', 'true'); copy.inert = true;
  copy.dataset.tabDockPreview = ''; copy.dataset.tabDragging = 'true';
  strip.append(copy);
  const layout = browserTabDragLayout(strip, copy);
  strip.dataset.tabDragging = 'true';
  let x = 0, previous = 0, frame = 0;
  const view = strip.ownerDocument.defaultView!;
  const scroll = (time: number) => {
    if (previous) {
      const before = strip.scrollLeft;
      scrollDraggedTabs(strip, x, time - previous);
      if (strip.scrollLeft !== before) layout.previewIncoming(x, grab);
    }
    previous = time;
    frame = view.requestAnimationFrame(scroll);
  };
  frame = view.requestAnimationFrame(scroll);
  return { strip, move(clientX: number) { x = clientX; return layout.previewIncoming(x, grab); }, remove() {
    view.cancelAnimationFrame(frame); strip.removeAttribute('data-tab-dragging');
    layout.finish(undefined, false); copy.remove();
  } };
}
