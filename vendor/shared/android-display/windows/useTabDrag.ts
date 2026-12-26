import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react';
import { randomUUID } from '../../crypto/randomUUID';
import type { Dock, Hit, Motion, Point, Port } from './types';

function measure(strip: HTMLDivElement, id: string): Dock {
  const box = strip.getBoundingClientRect();
  const centers = Array.from(strip.querySelectorAll<HTMLElement>('[data-tab-id]'),
    tab => box.left + tab.offsetLeft - strip.scrollLeft + tab.offsetWidth / 2);
  const frame = Math.max(0, (window.outerWidth - window.innerWidth) / 2);
  const title = Math.max(0, window.outerHeight - window.innerHeight - frame);
  return { window: id, left: box.left, top: box.top, width: box.width, height: box.height,
    scale: devicePixelRatio || 1, centers, screenX: window.screenX + frame, screenY: window.screenY + title };
}

function pan(strip: HTMLDivElement, edge: number, width: number) {
  const direction = edge < strip.clientWidth / 2 ? -1 : 1;
  const limit = Math.max(0, width - strip.clientWidth);
  let last = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const delta = direction * Math.min(16, Math.max(1, (now - last) * .4));
    const previous = strip.scrollLeft;
    strip.scrollLeft = Math.max(0, Math.min(limit, previous + delta));
    last = now;
    if (Math.abs(strip.scrollLeft - previous) > .1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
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
  const [geometry, setGeometry] = useState<{ left: number; width: number }[]>([]);
  useLayoutEffect(() => {
    const strip = ref.current;
    if (!strip || !port || !visible) return;
    let last = '';
    const report = () => {
      const area = measure(strip, port.id);
      const key = JSON.stringify(area);
      if (key === last) return;
      last = key;
      setGeometry(Array.from(strip.querySelectorAll<HTMLElement>('[data-tab-id]'),
        tab => ({ left: tab.offsetLeft, width: tab.offsetWidth })));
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
  const edge = hit?.edge;
  const end = geometry.at(-1);
  // Ignore transforms used for previews. Measuring scrollWidth here would
  // let the animated gap extend the pan beyond the last real tab.
  const width = end ? end.left + end.width : 0;
  useEffect(() => {
    const strip = ref.current;
    if (!strip || !visible || edge == null || width <= strip.clientWidth) return;
    return pan(strip, edge, width);
  }, [visible, edge, width]);
  const pointer = edge == null ? null : edge + (ref.current?.scrollLeft ?? 0);
  const slot = pointer === null ? hit?.index : geometry.filter(box => box.left + box.width / 2 < pointer).length;
  return { ref, geometry, slot };
}

const threshold = 7;
const toPoint = (event: PointerEvent): Point => ({
  x: event.clientX, y: event.clientY, scale: window.devicePixelRatio || 1, mouse: event.pointerType === 'mouse',
});

/** One native operation in flight. Do not enqueue stale positions while a new
 * WebView2 controller is being created. A release or Escape wins over queued moves. */
class DragQueue {
  private busy = false;
  private queued?: Motion;
  private ended = false;
  private readonly token = randomUUID();

  constructor(private port: Port, private id: string) {}

  send(point: Point, drop = false) {
    if (this.ended) return;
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
      }
    } catch { this.cancel(); }
    finally { this.busy = false; }
  }

  cancel() {
    if (this.ended) return;
    this.ended = true;
    this.queued = undefined;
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

function capture(start: Start) {
  const { node, event, id, port } = start;
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true };
  const pointer = event.pointerId;
  let active: DragQueue | undefined;
  let animation = 0;
  let next: Point | undefined;

  const end = (release?: PointerEvent) => {
    if (listeners.signal.aborted) return;
    listeners.abort();
    cancelAnimationFrame(animation);
    if (node.hasPointerCapture(pointer)) node.releasePointerCapture(pointer);
    if (release) active?.send(toPoint(release), true);
    else active?.cancel();
    start.marker();
    start.stop(!!active);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    if (!active && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < threshold) return;
    e.preventDefault();
    active ??= new DragQueue(port, id);
    next = toPoint(e);
    if (!animation) animation = requestAnimationFrame(() => {
      animation = 0;
      if (next) { start.marker(next); active?.send(next); }
    });
  };
  node.setPointerCapture(pointer);
  window.addEventListener('pointermove', move, options);
  window.addEventListener('pointerup', e => { if (e.pointerId === pointer) end(e); }, options);
  window.addEventListener('pointercancel', e => { if (e.pointerId === pointer) end(); }, options);
  node.addEventListener('lostpointercapture', e => { if (e.pointerId === pointer) end(); }, options);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); }
  }, options);
  window.addEventListener('contextmenu', () => end(), options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(); }, options);
  window.addEventListener('pagehide', () => end(), options);
  return () => end();
}

export function useTabDrag(port?: Port) {
  const pending = useRef<() => void>();
  const suppress = useRef(false);
  const [pointer, setPointer] = useState<{ id: string; point: Point }>();
  useEffect(() => () => pending.current?.(), [port]);
  const start = (id: string, event: ReactPointer<HTMLElement>) => {
    if (!port || !event.isPrimary || event.button !== 0 || pending.current) return;
    suppress.current = false;
    pending.current = capture({ node: event.currentTarget, event: event.nativeEvent, port, id,
      marker: point => setPointer(point && { id, point }),
      stop: dragged => { suppress.current = dragged; pending.current = undefined; } });
  };
  return { start, pointer, clicked: () => !suppress.current };
}
