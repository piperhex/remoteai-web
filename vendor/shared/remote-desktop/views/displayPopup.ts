import { isTauri } from '@tauri-apps/api/core';
import { Window as NativeWindow } from '@tauri-apps/api/window';
import { randomUUID } from '../../crypto/randomUUID';
import { preparePopupDocument } from '../../browser/overlays/popupDocument';

const READY_TIMEOUT_MS = 8000;

/** WebView2 must receive its native popup controller via window.open to share this media stream. */
export async function openDisplayPopup(title: string) {
  const label = `remote-display-${randomUUID()}`;
  const url = `about:blank#${label}`;
  const view = window.open(url, '_blank', 'popup,width=1080,height=720,resizable=yes');
  if (!view) throw new Error('client.remoteDesktop.displayWindowUnavailable');
  const close = () => {
    if (isTauri()) {
      void NativeWindow.getByLabel(label).then(target => target?.close()).catch(() => view.close());
    } else if (!view.closed) view.close();
  };
  try {
    const deadline = performance.now() + READY_TIMEOUT_MS;
    while (view.location.href !== url || view.document.readyState !== 'complete') {
      if (view.closed || performance.now() >= deadline) throw new Error('client.remoteDesktop.displayWindowUnavailable');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    const stopStyles = preparePopupDocument(view);
    view.document.title = title;
    return { view, dispose() { stopStyles(); close(); } };
  } catch (error) { close(); throw error; }
}
