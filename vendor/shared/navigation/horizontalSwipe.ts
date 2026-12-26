import {
  horizontalDirection, verticalSwipe, SWIPE_COMPLETE_DISTANCE, SWIPE_LONG_PRESS_MS,
  type SwipeDirection, type SwipeProgress,
} from './pageSwipe';

interface Swipe {
  x: number; y: number; id: number; started: number; direction?: SwipeDirection; listeners: AbortController;
}
export interface HorizontalSwipeOptions extends SwipeProgress {
  surface: (target: EventTarget | null) => Element | null;
  onLeft?: () => void; onRight?: () => void;
}

function createSwipeHandlers({ surface, onLeft, onRight, onMove, onEnd }: HorizontalSwipeOptions) {
  let swipe: Swipe | null = null;
  const actions = { left: onLeft, right: onRight };
  const hasSelection = () => window.getSelection()?.isCollapsed === false;
  const release = () => {
    const current = swipe;
    swipe = null;
    current?.listeners.abort();
    return current;
  };
  const cancel = () => { if (release()?.direction) onEnd?.(); };
  const start = (event: TouchEvent) => {
    cancel();
    if (event.touches.length !== 1 || hasSelection() || !surface(event.target)) return;
    const touch = event.touches[0];
    // A loading row can disappear mid-drag. Subsequent touches still go to that node but no longer reach document.
    const listeners = new AbortController();
    swipe = { x: touch.clientX, y: touch.clientY, id: touch.identifier, started: Date.now(), listeners };
    const options = { capture: true, passive: false, signal: listeners.signal };
    touch.target.addEventListener('touchmove', move as EventListener, options);
    touch.target.addEventListener('touchend', end as EventListener, options);
    touch.target.addEventListener('touchcancel', cancel, options);
  };
  const move = (event: TouchEvent) => {
    if (!swipe) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== swipe.id || hasSelection()) { cancel(); return; }
    const dx = touch.clientX - swipe.x;
    const dy = touch.clientY - swipe.y;
    if (!swipe.direction) {
      if (verticalSwipe(dx, dy) || Date.now() - swipe.started >= SWIPE_LONG_PRESS_MS) { cancel(); return; }
      const direction = horizontalDirection(dx, dy);
      if (direction && !actions[direction]) { cancel(); return; }
      swipe.direction = direction;
    }
    if (swipe.direction && event.cancelable) event.preventDefault();
    if (swipe.direction) onMove?.(dx, swipe.direction);
  };
  const end = (event: TouchEvent) => {
    const current = release();
    if (!current?.direction) return;
    if (event.touches.length || hasSelection()) { onEnd?.(); return; }
    const touch = Array.from(event.changedTouches).find(item => item.identifier === current.id);
    if (!touch) { onEnd?.(); return; }
    // A completed drag must not also click the row or button beneath it.
    if (event.cancelable) event.preventDefault();
    const direction = horizontalDirection(touch.clientX - current.x, touch.clientY - current.y,
      SWIPE_COMPLETE_DISTANCE);
    const completed = direction === current.direction ? direction : undefined;
    onEnd?.(completed);
    if (completed) actions[completed]?.();
  };
  return { start, cancel };
}

/** Standalone frames and React views use the same direction, distance and cancellation rules. */
export function listenForHorizontalSwipe(options: HorizontalSwipeOptions) {
  const { start, cancel } = createSwipeHandlers(options);
  document.addEventListener('touchstart', start, { capture: true, passive: true });
  return () => {
    cancel();
    document.removeEventListener('touchstart', start, true);
  };
}
