import { invoke } from '@tauri-apps/api/core';
import type { BrowserPopup } from './popup';

export function dragVisibility(popup: Pick<BrowserPopup, 'id' | 'view' | 'nativeWindow'>) {
  let coveredBy: Window | null = null;
  let size: { width: number; height: number } | undefined;
  const nativeVisible = (visible: boolean) => invoke<void>('browser_tab_drag_visibility', { windowId: popup.id, visible });
  return {
    async cover(target: Window) {
      if (coveredBy === target) return;
      if (popup.nativeWindow) {
        if (!coveredBy) await nativeVisible(false);
      } else {
        // Web popups have no hide API. Keep the existing window behind the destination, within its bounds.
        const view = popup.view;
        size ??= { width: view.outerWidth, height: view.outerHeight };
        if (view.outerWidth > target.outerWidth || view.outerHeight > target.outerHeight) {
          view.resizeTo(Math.min(size.width, target.outerWidth), Math.min(size.height, target.outerHeight));
        }
        target.focus();
        view.moveTo(target.screenX, target.screenY);
      }
      coveredBy = target;
    },
    restoreSize() {
      if (!size) return;
      if (popup.view.outerWidth !== size.width || popup.view.outerHeight !== size.height) {
        popup.view.resizeTo(size.width, size.height);
      }
      size = undefined;
    },
    async reveal() {
      if (!coveredBy) return;
      if (popup.nativeWindow) await nativeVisible(true);
      else popup.view.focus();
      coveredBy = null;
    },
  };
}
