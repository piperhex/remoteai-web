import { browserTabDragLayout } from '../../provider-market/browserTabDragLayout';
import { scrollDraggedTabs } from '../../provider-market/browserTabDragScroll';

export const DETACH_MARGIN = 8;

// Keep the label opaque and above its neighbors while their paths cross on Escape.
function settle(tab: HTMLElement) {
  const [motion] = tab.getAnimations();
  if (!motion) return;
  tab.dataset.tabSettling = 'true';
  const clear = () => { delete tab.dataset.tabSettling; };
  void motion.finished.then(clear, clear);
}

/** Both ends of the handoff use the built-in browser's measured tab layout.
 * Only the tab chrome moves. The video remains attached until the actual drop. */
export function tabPreview(strip: HTMLElement, tab: HTMLElement, grabX: number) {
  const layout = browserTabDragLayout(strip, tab);
  const incoming = tab.hasAttribute('data-tab-dock-preview');
  const ids = Array.from(strip.querySelectorAll<HTMLElement>('[data-overflow-tab]'), node => node.dataset.path);
  const from = ids.indexOf(tab.dataset.path);
  const start = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
  let destination: ReturnType<typeof layout.preview>;
  let pointer = 0, previous = 0, frame = 0;

  const render = () => {
    if (incoming) return layout.previewIncoming(strip.getBoundingClientRect().left + pointer, grabX);
    destination = layout.preview(pointer + strip.scrollLeft - grabX - start);
    return destination;
  };
  const scroll = (time: number) => {
    const before = strip.scrollLeft;
    const x = strip.getBoundingClientRect().left + pointer;
    scrollDraggedTabs(strip, x, Math.max(1, time - previous));
    previous = time;
    frame = 0;
    if (strip.scrollLeft !== before) {
      render();
      frame = requestAnimationFrame(scroll);
    }
  };
  strip.dataset.tabDragging = 'true';
  tab.dataset.tabDragging = 'true';
  return {
    move(x: number) {
      pointer = x;
      const target = render();
      if (!frame && strip.scrollWidth > strip.clientWidth) {
        previous = performance.now();
        frame = requestAnimationFrame(scroll);
      }
      return target ? ids.indexOf(target.id) + Number(target.after) : from;
    },
    finish(commit: boolean) {
      cancelAnimationFrame(frame);
      delete strip.dataset.tabDragging;
      delete tab.dataset.tabDragging;
      layout.finish(commit ? destination : undefined, !incoming);
      if (!incoming) settle(tab);
    },
  };
}
