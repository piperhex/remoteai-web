import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react';
import { randomUUID } from '../../crypto/randomUUID';
import { DETACH_MARGIN, tabPreview } from './tabPreview';
import type { Dock, Hit, Motion, Point, Port } from './types';

// The remaining space after the launcher is still a drop target when there are only a few tabs.
const tabArea = (strip: HTMLElement) => strip.closest<HTMLElement>('[data-tab-area]') ?? strip;

function measure(strip: HTMLDivElement, id: string): Dock {
  const box = tabArea(strip).getBoundingClientRect();
  const centers = Array.from(strip.querySelectorAll<HTMLElement>('[data-tab-id]'),
    tab => box.left + tab.offsetLeft - strip.scrollLeft + tab.offsetWidth / 2);
  const frame = Math.max(0, (window.outerWidth - window.innerWidth) / 2);
  const title = Math.max(0, window.outerHeight - window.innerHeight - frame);
  return { window: id, left: box.left, top: box.top, width: box.width, height: box.height,
    scale: devicePixelRatio || 1, centers, screenX: window.screenX + frame, screenY: window.screenY + title };
}

function wheel(event: WheelEvent) {
  const strip = event.currentTarget as HTMLElement;
  if (event.ctrlKey || event.deltaX || !event.deltaY || strip.scrollWidth <= strip.clientWidth) return;
  const before = strip.scrollLeft;
  strip.scrollLeft += event.deltaY * (event.deltaMode === 0 ? 1 : 30);
  if (before !== strip.scrollLeft) event.preventDefault();
}

export function useStrip(port: Port | undefined, ids: string, visible: boolean, hit?: Hit) {
  const ref = useRef<HTMLDivElement>(null);
  const preview = useRef<ReturnType<typeof tabPreview>>();
  useLayoutEffect(() => {
    const strip = ref.current;
    if (!strip || !port || !visible) return;
    let last = '';
    const report = () => {
      const area = measure(strip, port.id);
      const key = JSON.stringify(area);
      if (key === last) return;
      last = key;
      port.area(area.width > 0 ? area : undefined);
    };
    let display = window.matchMedia('(resolution: ' + devicePixelRatio + 'dppx)');
    const changeMonitor = () => {
      report();
      display = window.matchMedia('(resolution: ' + devicePixelRatio + 'dppx)');
      display.addEventListener('change', changeMonitor, { once: true });
    };
    display.addEventListener('change', changeMonitor, { once: true });
    const observer = new ResizeObserver(report);
    observer.observe(tabArea(strip));
    observer.observe(strip);
    strip.querySelectorAll('[data-tab-id]').forEach(tab => observer.observe(tab));
    strip.addEventListener('scroll', report);
    strip.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('resize', report);
    window.addEventListener('focus', report);
    report();
    return () => {
      observer.disconnect();
      display.removeEventListener('change', changeMonitor);
      strip.removeEventListener('scroll', report);
      strip.removeEventListener('wheel', wheel);
      window.removeEventListener('resize', report);
      window.removeEventListener('focus', report);
      port.area();
    };
  }, [port, ids, visible]);
  const grab = hit?.grab;
  useLayoutEffect(() => {
    const strip = ref.current;
    const tab = strip?.querySelector<HTMLElement>('[data-tab-dock-preview]');
    if (!strip || !tab || !visible || grab == null) return;
    preview.current = tabPreview(strip, tab, grab);
    return () => {
      preview.current?.finish(false);
      preview.current = undefined;
    };
  }, [grab, visible, ids]);
  useLayoutEffect(() => {
    if (hit) preview.current?.move(hit.x);
  }, [hit, visible, ids]);
  return ref;
}

const DRAG_THRESHOLD = 7;
function sourceDrag(node: HTMLElement, event: PointerEvent) {
  const tab = node.closest<HTMLElement>('[data-tab-id]')!;
  const strip = tab.closest<HTMLElement>('[role=tablist]')!;
  const grab = { x: event.clientX - tab.getBoundingClientRect().left,
    y: event.clientY - strip.getBoundingClientRect().top };
  let preview: ReturnType<typeof tabPreview> | undefined;
  const finish = (commit: boolean) => {
    preview?.finish(commit);
    preview = undefined;
  };
  return { finish, update(e: PointerEvent, floating: boolean): Point {
    const { clientX: x, clientY: y } = e;
    const box = tabArea(strip).getBoundingClientRect();
    const point: Point = { x, y, grab, scale: window.devicePixelRatio || 1, mouse: e.pointerType === 'mouse' };
    if (floating || Math.max(box.left - x, x - box.right, box.top - y, y - box.bottom) > DETACH_MARGIN) {
      finish(false);
    } else {
      preview ??= tabPreview(strip, tab, grab.x);
      point.slot = preview.move(x - box.left);
    }
    return point;
  } };
}

/** One native operation in flight. Do not enqueue stale positions while a new
 * WebView2 controller is being created. A release or Escape wins over queued moves. */
class DragQueue {
  private busy = false;
  private started = false;
  private queued?: Motion;
  private ended = false;
  private readonly token = randomUUID();

  constructor(private port: Port, private id: string, private settle: (commit: boolean) => void) {}

  send(point: Point, drop = false) {
    if (this.ended) return;
    // Sorting is local until the pointer leaves the strip. Keep the compositor
    // independent of native IPC and other windows' snapshot/render latency.
    if (!this.started && point.slot != null && !drop) return;
    this.started = true;
    this.ended = drop;
    this.queued = { kind: 'drag', token: this.token, id: this.id, point, drop };
    void this.drain();
  }

  private async drain() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queued) {
        const motion = this.queued;
        this.queued = undefined;
        await this.port.act(motion);
        if (motion.drop) this.settle(!this.port.snapshot().failure && motion.point.slot != null);
      }
    } catch { this.settle(false); this.cancel(); }
    finally { this.busy = false; }
  }

  cancel(retired = false) {
    if (this.ended) return;
    this.ended = true;
    this.queued = undefined;
    if (!this.started || retired) return;
    void this.port.act({ kind: 'cancel', token: this.token }).catch(() => undefined);
  }
}

interface Start {
  port: Port;
  id: string;
  node: HTMLElement;
  event: PointerEvent;
  marker: (point?: Point) => void;
  stop: (dragged: boolean) => void;
}

function watchPointer(start: Start, move: (event: PointerEvent) => void,
  end: (release?: PointerEvent) => void, dragging: () => boolean) {
  const { node, event } = start;
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true };
  const pointer = event.pointerId;
  node.setPointerCapture(pointer);
  window.addEventListener('pointermove', e => { if (e.pointerId === pointer) move(e); }, options);
  window.addEventListener('pointerup', e => { if (e.pointerId === pointer) end(e); }, options);
  window.addEventListener('pointercancel', e => { if (e.pointerId === pointer) end(); }, options);
  window.addEventListener('lostpointercapture', e => {
    if (e.pointerId === pointer && (e.target === node || !node.isConnected)) end();
  }, options);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); }
  }, options);
  window.addEventListener('contextmenu', e => {
    // A slow touch can start a drag while still inside the long-press tolerance.
    if (dragging()) { e.preventDefault(); e.stopPropagation(); }
    else end();
  }, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(); }, options);
  window.addEventListener('pagehide', () => end(), options);
  listeners.signal.addEventListener('abort', () => {
    if (node.hasPointerCapture(pointer)) node.releasePointerCapture(pointer);
  }, { once: true });
  return listeners;
}

function capture(start: Start) {
  const { node, event, id, port } = start;
  const previousFocus = document.activeElement;
  let active: DragQueue | undefined;
  let animation = 0;
  let next: PointerEvent | undefined;
  const sort = sourceDrag(node, event);
  const update = (e: PointerEvent) => sort.update(e, port.snapshot().layout.drag?.floating === port.id);
  const activate = (e: PointerEvent) => {
    if (!active && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) >= DRAG_THRESHOLD) {
      active = new DragQueue(port, id, sort.finish);
    }
    return active;
  };
  const end = (release?: PointerEvent, retired = false) => {
    if (listeners.signal.aborted) return;
    listeners.abort();
    cancelAnimationFrame(animation);
    // A fast release outside the view can be the first event past the threshold.
    const drop = release && node.isConnected && activate(release);
    if (drop && release) drop.send(update(release), true);
    else {
      active?.cancel(retired);
      sort.finish(false);
      // A popup cancellation can end capture during React's layout cleanup.
      // Restore the player after React restores the pressed tab, without stealing
      // focus from a control the user has since selected.
      if (active && previousFocus instanceof HTMLElement) queueMicrotask(() => {
        if (node === document.activeElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      });
    }
    start.marker();
    start.stop(!!active);
  };
  const move = (e: PointerEvent) => {
    if (!activate(e)) return;
    e.preventDefault();
    next = e;
    if (!animation) animation = requestAnimationFrame(() => {
      animation = 0;
      if (!next || !node.isConnected) return end();
      const point = update(next);
      start.marker(point);
      active?.send(point);
    });
  };
  const listeners = watchPointer(start, move, end, () => !!active);
  return (retired = false) => end(undefined, retired);
}

export function useTabDrag(port?: Port, sourceToken?: string) {
  const pending = useRef<(retired?: boolean) => void>();
  const suppress = useRef(false);
  const [pointer, setPointer] = useState<{ id: string; point: Point }>();
  useEffect(() => () => pending.current?.(), [port]);
  // Drop the captured pointer as soon as another window cancels this gesture.
  useLayoutEffect(() => {
    if (!sourceToken) return;
    const stop = pending.current;
    return () => stop?.(port?.snapshot().layout.drag?.token !== sourceToken);
  }, [port, sourceToken]);
  const start = (id: string, event: ReactPointer<HTMLElement>) => {
    if (!port || !event.isPrimary || event.button !== 0 || pending.current) return;
    // Reserve the primary mouse button for dragging, even after a stationary hold.
    // Touch long-press and the secondary mouse button still reach the context menu.
    if (event.pointerType === 'mouse') event.stopPropagation();
    suppress.current = false;
    pending.current = capture({ node: event.currentTarget, event: event.nativeEvent, port, id,
      marker: point => setPointer(last => {
        if (last?.id === id && last.point.slot != null && point?.slot != null) return last;
        return point && { id, point };
      }),
      stop: dragged => { suppress.current = dragged; pending.current = undefined; } });
  };
  return { start, pointer, clicked: () => !suppress.current };
}
