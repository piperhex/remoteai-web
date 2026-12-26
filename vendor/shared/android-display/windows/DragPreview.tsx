import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Workspace } from '../useWorkspace';
import { label } from '../model';
import styles from '../workspace.module.less';

const MAX_EDGE = 640;
const channel = (token: string) => new BroadcastChannel('remoteai.android-display.preview.' + token);

/** A single bounded copy of already painted pixels. Never encode the video,
 * wake a background tab or grant a preview permission to read the stream. */
function sample(canvas: HTMLCanvasElement) {
  const factor = Math.min(1, MAX_EDGE / Math.max(canvas.width, canvas.height));
  const scaled = document.createElement('canvas');
  scaled.width = Math.max(1, Math.round(canvas.width * factor));
  scaled.height = Math.max(1, Math.round(canvas.height * factor));
  const context = scaled.getContext('2d', { alpha: false });
  if (!context) return;
  context.drawImage(canvas, 0, 0, scaled.width, scaled.height);
  return context.getImageData(0, 0, scaled.width, scaled.height);
}

export function usePreviewSource(ws: Workspace, canvas: RefObject<HTMLCanvasElement>, ready: boolean) {
  const drag = ws.layout.drag;
  const token = drag?.floating && drag.source !== drag.floating && drag.source === ws.window?.id
    && drag.id === ws.active?.id && ready ? drag.token : undefined;
  useEffect(() => {
    if (!token) return;
    const bus = channel(token);
    bus.onmessage = ({ data }) => {
      if (data !== 'request' || !canvas.current) return;
      bus.onmessage = null;
      try {
        const pixels = sample(canvas.current);
        if (pixels) bus.postMessage(pixels);
      } catch { /* An unavailable canvas only affects the optional drag image. */ }
    };
    // Either WebView can finish initializing its end first.
    bus.postMessage('offer');
    return () => bus.close();
  }, [token, canvas]);
}

/** The provisional window can show the still while the real decoder warms up.
 * A successful commit or rollback releases the last reference to it. */
export function usePreviewImage(ws: Workspace) {
  const [still, setStill] = useState<{ id: string; image: ImageData }>();
  const { id, token } = ws.preview ?? {};
  const current = id ?? ws.incoming?.active;
  useEffect(() => {
    if (!current) setStill(undefined);
  }, [current]);
  useEffect(() => {
    if (!token || !id) return;
    const bus = channel(token);
    bus.onmessage = ({ data }) => {
      if (data === 'offer') return bus.postMessage('request');
      if (data instanceof ImageData && data.width <= MAX_EDGE && data.height <= MAX_EDGE) {
        setStill({ id, image: data });
        bus.onmessage = null;
      }
    };
    bus.postMessage('request');
    return () => bus.close();
  }, [id, token]);
  return still && still.id === current ? still.image : undefined;
}

export function DragPreview({ image, name }: { image: ImageData; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    canvas.current?.getContext('2d')?.putImageData(image, 0, 0);
  }, [image]);
  return <div className={styles.preview} role="status">
    <canvas ref={canvas} data-preview="true" width={image.width} height={image.height} aria-hidden="true" />
    <span className={styles.notice}>{label('moving', { app: name })}</span>
  </div>;
}
