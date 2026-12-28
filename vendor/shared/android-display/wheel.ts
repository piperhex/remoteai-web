import type { Control, Point } from './protocol';

const FRAME_MS = 16;
const START_MS = FRAME_MS * 3;
const STEPS = 5;
const RELEASE_MS = 180;
const NOTCH_PIXELS = 100;
const SCALE_PER_NOTCH = 1.22;
const MIN_SPAN_MM = 27;
const MM_PER_INCH = 25.4;
const START_OFFSET = .2;
const EDGE_ROOM = 1.3;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function geometry(point: Point, dpi: number) {
  const { x, y, width, height } = point;
  const roomX = Math.min(x, width - 1 - x);
  const roomY = Math.min(y, height - 1 - y);
  // ScaleGestureDetector ignores moves below its minimum physical span (about 319 px at 300 dpi).
  // Leave enough travel for both directions, even on a narrow portrait display.
  const minimum = Math.ceil(dpi * MIN_SPAN_MM / MM_PER_INCH / 2) + 2;
  const half = Math.floor((Math.max(width, height) - 1) / 2);
  const margin = Math.min(half, Math.ceil(Math.max(minimum * 1.85, Math.min(width, height) * .36)));
  const horizontal = width > 2 * margin && (height <= 2 * margin || roomX >= roomY);
  // Keep the midpoint under the cursor. Only inset it near corners where neither axis has enough room.
  const max = Math.max(horizontal ? roomX : roomY, margin);
  const center = horizontal ? clamp(x, max, width - 1 - max) : clamp(y, max, height - 1 - max);
  const radius = margin / EDGE_ROOM;
  return { ...point, x: horizontal ? center : x, y: horizontal ? y : center, horizontal,
    min: Math.min(minimum, radius * (1 - START_OFFSET)), max, radius, target: radius, steps: 0 };
}

/** Each wheel burst holds two real contacts. The phone sees a changing span, never a mouse drag. */
export class WheelPinch {
  private active?: ReturnType<typeof geometry>;
  private frame?: number;
  private release?: number;

  constructor(private send: (event: Control) => void, private dpi: number) {}

  private emit(action: 0 | 1 | 2, radius: number) {
    const { x, y, width, height, horizontal } = this.active!;
    const dx = horizontal ? Math.round(radius) : 0;
    const dy = horizontal ? 0 : Math.round(radius);
    this.send({ kind: 'pinch', action, width, height, x: x - dx, y: y - dy, x2: x + dx, y2: y + dy });
  }

  private step = () => {
    this.frame = undefined;
    const gesture = this.active;
    if (!gesture?.steps) return;
    const previous = gesture.radius;
    gesture.radius += (gesture.target - previous) / gesture.steps;
    if (Math.round(previous) !== Math.round(gesture.radius)) this.emit(2, gesture.radius);
    if (--gesture.steps) this.frame = window.setTimeout(this.step, FRAME_MS);
  };

  wheel(point: Point, event: WheelEvent) {
    if (!event.deltaY || Math.min(point.width, point.height) < 8) return;
    const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? NOTCH_PIXELS : 1;
    const notches = clamp(-event.deltaY * unit / NOTCH_PIXELS, -3, 3);
    const current = this.active;
    if (current && (current.width !== point.width || current.height !== point.height
      || (!current.steps && current.target === (notches > 0 ? current.max : current.min)))) this.end();
    if (!this.active) {
      this.active = geometry(point, this.dpi);
      const { radius } = this.active;
      // Cross Android's touch slop before sending the scale change, even for a single wheel tick.
      this.emit(0, radius * (1 - Math.sign(notches) * START_OFFSET));
      this.emit(2, radius);
      // Let Android establish its baseline span before it batches motion for the next display frame.
      this.frame = window.setTimeout(this.step, START_MS);
    }
    const gesture = this.active;
    const next = clamp(gesture.target * SCALE_PER_NOTCH ** notches, gesture.min, gesture.max);
    if (next !== gesture.target) gesture.steps = STEPS;
    gesture.target = next;
    if (this.frame === undefined) this.frame = window.setTimeout(this.step, FRAME_MS);
    window.clearTimeout(this.release);
    this.release = window.setTimeout(this.end, RELEASE_MS);
  }

  end = () => {
    if (!this.active) return;
    this.emit(1, this.active.radius);
    this.dispose();
  };

  dispose() {
    window.clearTimeout(this.release);
    window.clearTimeout(this.frame);
    this.frame = this.active = undefined;
  }
}
