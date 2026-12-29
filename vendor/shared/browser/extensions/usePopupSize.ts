import { useEffect, useRef, useState } from 'react';
import { observeBrowserView } from '../viewUpdates';
import type { usePanelTransport } from './usePanelTransport';

export const initialPopupSize = { width: 320, height: 100 };
type Size = typeof initialPopupSize;
const maxLayoutPasses = 3;
const initialRetryWindowMs = 1500;

function sameSize(previous: Size | undefined, next: Size) {
  return previous?.width === next.width && previous.height === next.height;
}

export function usePopupSize(transport: ReturnType<typeof usePanelTransport>) {
  const [size, setSize] = useState<Size>();
  const request = useRef(transport.request);
  request.current = transport.request;
  useEffect(() => {
    if (!transport.ready) return;
    let stopped = false, passes = 0;
    let allocated: Size | undefined;
    let pending = Promise.resolve();
    // A missing initial layout must not leave the panel hidden. This timeout performs no request.
    const fallback = () => {
      if (!stopped) setSize(previous => previous ?? allocated ?? initialPopupSize);
    };
    const timer = setTimeout(fallback, initialRetryWindowMs);
    const stop = observeBrowserView(transport, { kind: 'measure', session: transport.session },
      () => request.current({ action: 'measure' }), ({ popupSize }) => {
        if (!popupSize || !Number.isFinite(popupSize.width) || !Number.isFinite(popupSize.height)
          || popupSize.width <= 0 || popupSize.height <= 0) return;
        pending = pending.then(async () => {
          if (stopped) return;
          if (passes < maxLayoutPasses && !sameSize(allocated, popupSize)) {
            allocated = popupSize;
            passes++;
            await request.current({ action: 'resize', ...popupSize });
          }
          // The host deduplicates identical sizes. Do not wait for a second identical frame.
          if (!stopped) setSize(previous => sameSize(previous, popupSize) ? previous : popupSize);
        }).catch(fallback);
      }, fallback);
    return () => { stopped = true; clearTimeout(timer); stop(); };
  }, [transport.ready, transport.session, transport.watch]);
  return size;
}
