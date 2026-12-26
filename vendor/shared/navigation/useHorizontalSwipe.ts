import { useEffect } from 'react';
import { listenForHorizontalSwipe, type HorizontalSwipeOptions } from './horizontalSwipe';

interface Options extends HorizontalSwipeOptions {
  enabled: boolean;
}

export function useHorizontalSwipe({ enabled, surface, onLeft, onRight, onMove, onEnd }: Options) {
  useEffect(() => {
    if (enabled) return listenForHorizontalSwipe({ surface, onLeft, onRight, onMove, onEnd });
  }, [enabled, surface, onLeft, onRight, onMove, onEnd]);
}
