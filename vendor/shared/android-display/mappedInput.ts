import type { InputQueue } from './input';
import { BACK, DEFAULT_KEYMAP, keyboardSource, mouseSource, screenPoint, type Keymap } from './keymap';
import type { Control, Point } from './protocol';

interface Options {
  read: () => Keymap;
  dragging: () => boolean;
  endZoom: () => void;
}

/** Bind releases to the original physical key, even if modifiers or the user's settings change. */
export class MappedInput {
  private held = new Map<string, number | Point | null>();
  private direct = new Set<number>();
  private mouse?: { id: number; source: string };
  touching = false;

  constructor(private canvas: HTMLCanvasElement, private queue: InputQueue, private options: Options) {}

  private press(source: string) {
    if (this.held.has(source)) return true;
    const map = this.options.read();
    const mapping = (map.enabled ? map : DEFAULT_KEYMAP).bindings.find(item => item.source === source);
    if (!mapping) return false;
    const { target } = mapping;
    this.options.endZoom();
    this.held.set(source, null);
    if (target === BACK) {
      this.queue.back();
    } else if (typeof target === 'number') {
      if (!this.direct.has(target) && !this.holdsKey(target)) {
        this.queue.send({ kind: 'key', code: target, down: true, meta: 0 });
      }
      this.held.set(source, target);
    } else if (!this.touching && !this.options.dragging()) {
      // A host accepts one touch gesture at a time. An overlapping key must not lift another finger.
      const point = screenPoint(target, this.canvas);
      this.touching = true;
      this.held.set(source, point);
      this.queue.send({ kind: 'touch', action: 0, ...point });
    }
    return true;
  }

  private holdsKey(code: number) {
    return Array.from(this.held.values()).includes(code);
  }

  private release(source: string) {
    const target = this.held.get(source);
    if (!this.held.delete(source)) return false;
    if (typeof target === 'number') {
      if (!this.direct.has(target) && !this.holdsKey(target)) {
        this.queue.send({ kind: 'key', code: target, down: false, meta: 0 });
      }
    } else if (target) {
      this.touching = false;
      this.queue.send({ kind: 'touch', action: 1, ...target });
    }
    return true;
  }

  key(event: KeyboardEvent) {
    if (event.type === 'keyup') return this.release(event.code);
    if (this.held.has(event.code)) return true;
    if (event.repeat) return false;
    const source = keyboardSource(event);
    return !!source && this.press(source);
  }

  // A mapped shortcut and its physical equivalent can overlap. Only the last release lifts the Android key.
  forward(input: Extract<Control, { kind: 'key' }>) {
    if (input.down) this.direct.add(input.code);
    else if (!this.direct.delete(input.code)) return;
    if (!this.holdsKey(input.code)) this.queue.send(input);
  }

  pointerDown(event: PointerEvent) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    const source = mouseSource(event.button);
    if (!source) return;
    event.preventDefault();
    if (!this.press(source)) return;
    this.mouse = { id: event.pointerId, source };
    this.canvas.setPointerCapture(event.pointerId);
    return true;
  }

  pointerUp = (event: PointerEvent) => {
    if (this.mouse && this.mouse.id === event.pointerId) {
      this.release(this.mouse.source);
      this.mouse = undefined;
    }
  };

  clear = () => {
    for (const source of this.held.keys()) this.release(source);
    for (const code of this.direct) this.queue.send({ kind: 'key', code, down: false, meta: 0 });
    this.direct.clear();
    this.mouse = undefined;
  };
}
