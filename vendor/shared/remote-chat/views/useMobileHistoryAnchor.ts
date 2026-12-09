import { useLayoutEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { restoreVirtualScroll, type VirtualScrollAnchor }
  from '../../chat/virtualScroll';
import { captureMobileHistory, trackMobileHistoryFollowing } from './mobileHistoryObserver';

/** Keep the visible row stable through decoded images, streamed text, disclosures and keyboard resizing. */
export function useMobileHistoryAnchor({ enabled, viewport, content, threadId, restoreReading, following }: {
  enabled: boolean; viewport: RefObject<HTMLDivElement>; content: RefObject<HTMLDivElement>;
  threadId?: string; restoreReading: () => boolean;
  following: MutableRefObject<boolean>;
}) {
  const snapshot = useRef<VirtualScrollAnchor | null>(null);
  const scope = useRef(threadId);
  useLayoutEffect(() => {
    const root = viewport.current;
    const body = content.current;
    if (!root || !body) return;
    if (scope.current !== threadId) { scope.current = threadId; snapshot.current = null; }
    if (!enabled && !snapshot.current) return;
    const release = trackMobileHistoryFollowing(root, following);
    // The outer message elements survive mode changes even when their rendering strategy changes.
    if (!restoreReading() && (snapshot.current?.anchor?.isConnected || snapshot.current?.bottom)) {
      restoreVirtualScroll(snapshot.current);
    }
    const remember = () => { if (root.clientHeight) snapshot.current = captureMobileHistory(root); };
    remember();
    const resize = new ResizeObserver(() => {
      if (!root.clientHeight) return;
      if (!restoreReading() && snapshot.current) restoreVirtualScroll(snapshot.current);
      remember();
    });
    if (enabled) { resize.observe(body); resize.observe(root); }
    root.addEventListener('scroll', remember, { passive: true });
    root.addEventListener('chat-virtual-layout-restored', remember);
    return () => {
      resize.disconnect(); release();
      root.removeEventListener('scroll', remember);
      root.removeEventListener('chat-virtual-layout-restored', remember);
    };
  }, [enabled, viewport, content, threadId, restoreReading, following]);
}
