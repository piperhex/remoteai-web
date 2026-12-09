import { useCallback, useRef, useState, type RefObject } from 'react';
import { captureThreadPosition, restoreThreadPosition, ThreadScrollPositions } from '../../chat/threadScrollPosition';

/** Keep the desired row even if the first cached page cannot display it yet. */
export function useReadingPosition(viewport: RefObject<HTMLElement>, supplied?: ThreadScrollPositions) {
  const [local] = useState(() => new ThreadScrollPositions());
  const positions = supplied ?? local;
  const scope = useRef<string>();
  const viewportTop = useRef<{ id?: string; top: number }>();
  const remember = useCallback(() => {
    const node = viewport.current;
    if (!node?.clientHeight) return;
    positions.remember(scope.current, captureThreadPosition(node));
    viewportTop.current = { id: scope.current, top: node.getBoundingClientRect().top };
  }, [positions, viewport]);
  const restore = useCallback(() => {
    const node = viewport.current;
    if (!node?.clientHeight) return false;
    const id = scope.current;
    let position = positions.get(id);
    const previous = viewportTop.current;
    const top = node.getBoundingClientRect().top;
    viewportTop.current = { id, top };
    if (!position) return false;
    // Desktop and phone headers differ in height. Keep a visible row at its screen position across that resize.
    if (previous && previous.id === id && previous.top !== top && position.messageId) {
      position = { ...position, top: position.top + previous.top - top };
      positions.remember(id, position);
    }
    if (!restoreThreadPosition(node, position)) node.scrollTop = position.offset;
    return true;
  }, [positions, viewport]);
  return { positions, scope, remember, restore };
}
