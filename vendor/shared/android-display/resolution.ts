import type { Size } from './protocol';

// Match the host's display limits and the encoder alignment used by automatic sizing.
export const DIMENSION = { min: 240, max: 4096, step: 8 } as const;
export const MAX_PIXELS = DIMENSION.max * 2160;
export type Edge = 'right' | 'bottom' | 'corner';

const alignDown = (value: number) => Math.floor(value / DIMENSION.step) * DIMENSION.step;

export function maximumSide(other: number) {
  return Math.min(DIMENSION.max, Math.floor(MAX_PIXELS / other));
}

function limitedGrowth(original: number, other: number) {
  return Math.max(original, alignDown(maximumSide(other)));
}

function adjustedSide(original: number, delta: number) {
  // Manual settings can contain odd sizes. Don't snap an untouched axis or a click.
  if (Math.abs(delta) < DIMENSION.step / 2) return original;
  const aligned = Math.round((original + delta) / DIMENSION.step) * DIMENSION.step;
  return Math.max(DIMENSION.min, Math.min(DIMENSION.max, aligned));
}

/** Deltas are in Android pixels, measured from the initial press, never the last preview. */
export function resized(original: Size, edge: Edge, dx: number, dy: number): Size {
  const width = edge === 'bottom' ? original.width : adjustedSide(original.width, dx);
  const height = edge === 'right' ? original.height : adjustedSide(original.height, dy);
  const pixels = width * height;
  if (pixels <= MAX_PIXELS) return { width, height };
  if (height <= original.height) return { width: limitedGrowth(original.width, height), height };
  if (width <= original.width) return { width, height: limitedGrowth(original.height, width) };
  // At the area limit, keep both growing axes at least as large as when the drag began.
  const scale = Math.sqrt(MAX_PIXELS / pixels);
  if (width * scale < original.width) {
    return { width: original.width, height: limitedGrowth(original.height, original.width) };
  }
  if (height * scale < original.height) {
    return { width: limitedGrowth(original.width, original.height), height: original.height };
  }
  return { width: Math.max(original.width, alignDown(width * scale)),
    height: Math.max(original.height, alignDown(height * scale)) };
}

/** Keep the preview anchored at the top left until it runs out of room in the fitted viewport. */
export function previewBox(original: Size, next: Size, rendered: Size, space?: Size) {
  const w = rendered.width * next.width / original.width;
  const h = rendered.height * next.height / original.height;
  const scale = space ? Math.min(1, space.width / w, space.height / h) : 1;
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return {
    width, height,
    left: space ? Math.min(0, (space.width + rendered.width) / 2 - width) : 0,
    top: space ? Math.min(0, (space.height + rendered.height) / 2 - height) : 0,
  };
}
