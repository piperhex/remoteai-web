import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type TouchEvent, type WheelEvent } from 'react';
import type { ChatMessagesProps } from '../client/messageProps';
import { isNearHistoryStart, shouldFollowScroll, shouldShowScrollToBottom }
  from '../../chat/scrollPosition';
import { useScrollMovement } from '../../chat/useScrollMovement';
import { restoreVirtualScroll, useVirtualScroll } from '../../chat/virtualScroll';
import { useHistoryPull } from '../../chat/useHistoryPull';
import { useHistoryContinuation } from '../../chat/useHistoryContinuation';
import { useCommittedCallback } from '../../chat/useCommittedCallback';
import { canScrollWithin } from '../../chat/canScrollWithin';
import { useReadingPosition } from './useReadingPosition';

const TOP_TOLERANCE = 1;

export function useHistoryScroll(
  { thread, loading, loadingMore, hasMore, loadOlder, historyLoad, scrollPositions, showLatest,
    hasNewer = Boolean(showLatest) }: ChatMessagesProps,
) {
  const list = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [showBottom, setShowBottom] = useState(false);
  const fetching = useRef(false);
  const movement = useScrollMovement(list, following);
  useVirtualScroll({ viewport: list, following, movement, scope: thread?.id });
  const { positions, scope, remember, restore } = useReadingPosition(list, scrollPositions);
  const updateScrollButton = useCallback(() => {
    const node = list.current;
    if (node) setShowBottom(shouldShowScrollToBottom({
      contentHeight: node.scrollHeight, viewportHeight: node.clientHeight, offset: node.scrollTop,
    }));
  }, []);
  useLayoutEffect(() => {
    scope.current = thread?.id;
    following.current = !positions.get(scope.current);
    fetching.current = false;
    const node = list.current;
    if (node && !restore()) node.scrollTop = node.scrollHeight;
    movement.remember(node);
    updateScrollButton();
  }, [thread?.id, positions, scope, restore, movement, updateScrollButton]);
  const more = () => {
    if (!hasMore || loading || loadingMore || fetching.current || !loadOlder || !list.current) return;
    continueHistory();
    following.current = false;
    remember();
    fetching.current = true;
    const current = scope.current;
    void loadOlder().finally(() => { if (scope.current === current) fetching.current = false; });
  };
  const continueHistory = useHistoryContinuation({
    threadId: thread?.id, result: historyLoad, hasMore, loading: Boolean(loading || loadingMore), loadOlder: more,
    nearTop: () => Boolean(list.current && isNearHistoryStart({
      offset: list.current.scrollTop, viewportHeight: list.current.clientHeight,
    })),
  });
  const pull = useHistoryPull(() => Boolean(list.current && list.current.scrollTop <= TOP_TOLERANCE), more);
  const touchPoint = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    return touch && !event.defaultPrevented && !canScrollWithin(event.target, event.currentTarget, -1)
      ? { x: touch.pageX, y: touch.pageY } : undefined;
  };
  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => pull.begin(touchPoint(event));
  const onTouchMove = (event: TouchEvent<HTMLDivElement>) => pull.move(touchPoint(event));
  const onScroll = useCommittedCallback(() => {
    const node = list.current;
    if (!node?.clientHeight) return;
    const offsetChange = movement.read(node);
    // Layout and resize effects already remember their restored position before the scroll event arrives.
    if (offsetChange === 0) return;
    following.current = !hasNewer && shouldFollowScroll({ contentHeight: node.scrollHeight,
      viewportHeight: node.clientHeight, offset: node.scrollTop, movement: offsetChange });
    if (following.current) {
      positions.forget(scope.current);
      if (loadingMore) showLatest?.();
    } else remember();
    updateScrollButton();
    if (offsetChange < 0 && isNearHistoryStart({ offset: node.scrollTop, viewportHeight: node.clientHeight })) more();
  });
  const follow = useCallback(() => {
    const node = list.current;
    if (!node?.clientHeight) return;
    // Lazy measurement or a history response can arrive before a pending reader scroll event.
    onScroll();
    if (following.current || !restore()) {
      following.current = true;
      node.scrollTop = node.scrollHeight;
    }
    movement.remember(node);
    updateScrollButton();
  }, [movement, onScroll, restore, updateScrollButton]);
  const firstItem = thread?.turns?.[0]?.items[0]?.id;
  useLayoutEffect(follow, [follow, firstItem, loading, loadingMore]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(follow);
    if (body.current) observer.observe(body.current, { box: 'border-box' });
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, [follow]);
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.deltaY >= 0 || event.ctrlKey || event.defaultPrevented
      || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (canScrollWithin(event.target, event.currentTarget, event.deltaY)) return;
    following.current = false;
    remember();
    if (event.currentTarget.scrollTop > 0) return;
    // At the top (including short histories), upward wheels do not produce a scroll event.
    more();
  };
  const toBottom = () => {
    positions.forget(scope.current);
    following.current = true;
    setShowBottom(false);
    const node = list.current;
    if (!node) return;
    restoreVirtualScroll({ root: node, bottom: true, top: 0, offset: node.scrollTop });
  };
  const onDisclosureClick = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || !event.target.closest('summary, [aria-expanded]')) return;
    following.current = false;
    remember();
  };
  return { list, content, body, following, restoreReading: restore,
    onScroll, onWheel, more, showBottom, toBottom, onDisclosureClick,
    onTouchStart, onTouchMove, onTouchEnd: pull.clear, onTouchCancel: pull.clear };
}
