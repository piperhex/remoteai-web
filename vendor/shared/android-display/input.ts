import type { AndroidClient, Binding, Control, Point } from './protocol';
import { bindIme, fitsCommit, imeKey, localTextKey, placeIme, type InputNotice } from './ime';
import { DEFAULT_CONFIG, problem } from './model';
import { androidKey, BACK, DEFAULT_KEYMAP, type Keymap } from './keymap';
import { MappedInput } from './mappedInput';
import { WheelPinch } from './wheel';

// Android can post the click resulting from ACTION_UP after a key injected in the same dispatch.
// Separate the first key after a tap by up to two 60 Hz refreshes. Drags and typing stay unthrottled.
const TAP_COMMIT_MS = 34;
const keyboard = (event: Control) => event.kind === 'key' || event.kind === 'text' || event.kind === 'commit';
const pinchMove = (event?: Control) => event?.kind === 'pinch' && event.action === 2;

export function position(canvas: HTMLCanvasElement, event: Pick<PointerEvent, 'clientX' | 'clientY'>): Point {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const scale = (offset: number, extent: number, pixels: number) =>
    Math.min(pixels - 1, Math.max(0, Math.floor(offset * pixels / Math.max(extent, 1))));
  return { x: scale(event.clientX - left, width, canvas.width),
    y: scale(event.clientY - top, height, canvas.height), width: canvas.width, height: canvas.height };
}

export function keyInput(event: KeyboardEvent, down: boolean): Control | undefined {
  if (event.isComposing || event.metaKey || event.key === 'Tab') return;
  const code = androidKey(event.key);
  if (!code) {
    if (down && event.key.length === 1 && !event.ctrlKey && !event.altKey) return { kind: 'text', text: event.key };
    return;
  }
  const meta = (event.shiftKey ? 1 : 0) | (event.altKey ? 2 : 0) | (event.ctrlKey ? 4096 : 0);
  return { kind: 'key', down, code, meta };
}

function scroll(delta: number) {
  return Math.round(Math.max(-32767, Math.min(32767, -delta * 20.48)));
}

/** Bind once to an immutable session and view token. Never resolve a queued event against the next tab. */
export class InputQueue {
  private pending: Control[] = [];
  private sequence = 0;
  private busy = false;
  private stopped = false;
  private nextKeyAt = 0;

  constructor(private client: AndroidClient, private target: Binding, private error: (error: unknown) => void,
    readonly notice: (key?: InputNotice) => void = () => {}) {}

  send = (event: Control) => {
    if (this.stopped) return;
    const last = this.pending.at(-1);
    if (event.kind === 'commit' && last?.kind === 'commit' && fitsCommit(last.text + event.text)) {
      last.text += event.text;
      return;
    }
    if (event.kind === 'touch' && event.action === 2 && last?.kind === 'touch' && last.action === 2) {
      this.pending.pop();
    }
    // A slow link may still be sending the down event. Keep an initial span and the latest one.
    if (pinchMove(event) && pinchMove(last) && pinchMove(this.pending.at(-2))) this.pending.pop();
    if (this.pending.length >= 256) {
      this.stop();
      this.error(new Error('client.androidDisplay.disconnected'));
      return;
    }
    this.pending.push(event);
    // Deliver both fingers and their initial movement in one trip to a remote computer.
    if (event.kind === 'pinch' && event.action === 0) queueMicrotask(() => void this.drain());
    else void this.drain();
  };

  private batch() {
    if (this.pending[0].kind === 'commit') return this.pending.splice(0, 1);
    let count = 0;
    let tap = false;
    for (const event of this.pending) {
      if (count === 64 || event.kind === 'commit' || (tap && keyboard(event))) break;
      if (pinchMove(event) && pinchMove(this.pending[count - 1])) break;
      if (event.kind === 'touch' && event.action === 1) tap = true;
      count++;
    }
    if (tap) this.nextKeyAt = performance.now() + TAP_COMMIT_MS;
    return this.pending.splice(0, count);
  }

  private async submit(events: Control[]) {
    const editing = events[0].kind === 'commit';
    try {
      const reply = await this.client.call({ action: 'input', ...this.target, sequence: ++this.sequence, events });
      if (!editing || this.stopped) return;
      if (reply?.editUnconfirmed) {
        // Keep pointer and key releases, but never carry queued text across an uncertain edit.
        const tap = this.pending.findIndex(event => event.kind === 'touch' && event.action === 1);
        this.pending = this.pending.filter((event, i) => event.kind !== 'commit' || (tap >= 0 && i > tap));
        this.notice('editUnconfirmed');
      } else this.notice();
    } catch (error) {
      // A rejected field is recoverable. Keep video, pointer input and sequence numbers alive.
      if (!editing || problem(error) !== 'inputUnavailable') throw error;
      if (!this.stopped) this.notice('inputUnavailable');
    }
  }

  private async drain() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      while (!this.stopped && this.pending.length) {
        const delay = this.nextKeyAt - performance.now();
        if (delay > 0 && keyboard(this.pending[0])) {
          await new Promise(resolve => window.setTimeout(resolve, delay));
          if (this.stopped) return;
        }
        await this.submit(this.batch());
      }
    } catch (error) {
      if (!this.stopped) this.error(error);
      this.stop();
    } finally { this.busy = false; }
  }

  back = () => {
    this.send({ kind: 'key', code: BACK, down: true, meta: 0 });
    this.send({ kind: 'key', code: BACK, down: false, meta: 0 });
  };

  stop() {
    this.stopped = true;
    this.pending = [];
  }
}

interface KeyboardOptions {
  mapped: MappedInput;
  ime?: HTMLTextAreaElement | null;
  computer: boolean;
  signal: AbortSignal;
}

function bindKeyboard(canvas: HTMLCanvasElement, queue: InputQueue, config: KeyboardOptions) {
  const { ime, computer, signal, mapped } = config;
  const options = { signal };
  const onKey = (event: KeyboardEvent) => {
    const down = event.type === 'keydown';
    const composing = imeKey(event);
    if ((!down || !composing) && mapped.key(event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // Still release a forwarded shortcut when its modifier was lifted before the printable key.
    if (composing || (down && computer && event.target === ime && localTextKey(event))) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape' && document.fullscreenElement) return;
    const input = keyInput(event, down);
    if (!input) return;
    event.preventDefault();
    event.stopPropagation();
    if (input.kind === 'key') return mapped.forward(input);
    queue.send(input);
  };
  const targets: HTMLElement[] = ime ? [canvas, ime] : [canvas];
  for (const target of targets) {
    target.addEventListener('keydown', onKey, options);
    target.addEventListener('keyup', onKey, options);
    target.addEventListener('blur', mapped.clear, options);
  }
  if (ime && computer) canvas.addEventListener('focus', () => ime.focus({ preventScroll: true }), options);
  window.addEventListener('blur', mapped.clear, options);
  if (ime) return bindIme(ime, { signal, computer, send: queue.send, notice: queue.notice });
}

interface CanvasOptions { computer?: boolean; pinch?: boolean; dpi?: number; keymap?: () => Keymap }

export function bindCanvas(canvas: HTMLCanvasElement, queue: InputQueue,
  ime?: HTMLTextAreaElement | null, config: CanvasOptions = {}) {
  const { computer = false, pinch = true, dpi = DEFAULT_CONFIG.dpi, keymap = () => DEFAULT_KEYMAP } = config;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const zoom = new WheelPinch(queue.send, dpi);
  let pointer: number | undefined;
  let last: Point | undefined;
  const mapped = new MappedInput(canvas, queue, { read: keymap, dragging: () => !!last, endZoom: zoom.end });
  const cancelComposition = bindKeyboard(canvas, queue, { ...options, ime, computer, mapped });
  const releaseTouch = () => {
    zoom.end();
    if (last) queue.send({ kind: 'touch', action: 1, ...last });
    last = pointer = undefined;
  };
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) {
      // A mapped mouse button can give the app keyboard focus without tapping its screen.
      if (mapped.pointerDown(event) && document.activeElement !== ime && document.activeElement !== canvas) {
        (ime ?? canvas).focus({ preventScroll: true });
      }
      return;
    }
    event.preventDefault();
    if (pointer !== undefined || mapped.touching) return;
    zoom.end();
    if (computer && ime) {
      cancelComposition?.();
      queue.notice();
      placeIme(ime, event);
    }
    (ime ?? canvas).focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    last = position(canvas, event);
    queue.send({ kind: 'touch', action: 0, ...last });
  }, options);
  canvas.addEventListener('pointermove', event => {
    if (!last || pointer !== event.pointerId) return;
    last = position(canvas, event);
    queue.send({ kind: 'touch', action: 2, ...last });
  }, options);
  canvas.addEventListener('pointerup', event => {
    mapped.pointerUp(event);
    if (!last || pointer !== event.pointerId) return;
    queue.send({ kind: 'touch', action: 1, ...position(canvas, event) });
    last = pointer = undefined;
  }, options);
  const cancelPointer = (event: PointerEvent) => {
    mapped.pointerUp(event);
    if (event.pointerId === pointer) releaseTouch();
  };
  canvas.addEventListener('lostpointercapture', cancelPointer, options);
  canvas.addEventListener('pointercancel', cancelPointer, options);
  canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
  canvas.addEventListener('auxclick', event => event.preventDefault(), options);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    event.stopPropagation();
    if (pointer !== undefined || mapped.touching || (!event.deltaX && !event.deltaY)) return;
    if (pinch && event.ctrlKey && event.deltaY) return zoom.wheel(position(canvas, event), event);
    // Lift both contacts before scrolling, even if Ctrl was just released.
    zoom.end();
    const unit = event.deltaMode === 0 ? 1 : 40;
    queue.send({ kind: 'scroll', ...position(canvas, event),
      dx: scroll(event.deltaX * unit), dy: scroll(event.deltaY * unit) });
  }, { ...options, passive: false });
  canvas.addEventListener('blur', releaseTouch, options);
  ime?.addEventListener('blur', releaseTouch, options);
  window.addEventListener('blur', releaseTouch, options);
  return () => {
    mapped.clear();
    controller.abort();
    zoom.dispose();
    queue.stop();
    ime?.blur();
  };
}
