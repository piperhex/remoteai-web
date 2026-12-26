import { webChatConnection } from './webChatConnection';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChatTarget } from '../../../../shared/remote-chat/useChatTarget';
import { chatStorageId } from '../../../../shared/remote-chat/devices';
import type { AuthSession } from '../types';
import { ChatController } from '../../../../shared/remote-chat/client/controller';
import { createBrowserHistoryVersions } from '../../../../shared/remote-chat/browserHistory';
import { createPreviewDownloads } from '../downloads/previews';
import { downloadOwner } from '../../../../shared/downloads/manager';
import { useActiveChatPolicy } from '../../../../shared/remote-chat/useActiveChatPolicy';
import { createWebSshProfiles } from '../sshProfiles';
import { browserDirectoryStorage } from '../../../../shared/chat/directory/storage';
import { DESKTOP_QUERY } from '../../../../shared/layout/useDesktopLayout';

const HISTORY_REFRESH_MS = 15_000;

function createController(session: AuthSession, deviceId: string, { phone, drafts, documentChat }: ChatTarget) {
  const controller = new ChatController(events => webChatConnection(session, deviceId, events, documentChat),
    undefined, createBrowserHistoryVersions(), { sshProfiles: createWebSshProfiles(session), drafts });
  controller.deferToolDetails = true;
  controller.pagedTurnReviews = true;
  controller.compactDirectory = window.matchMedia?.(DESKTOP_QUERY).matches === false;
  if (phone) controller.setPhone(phone);
  controller.documentChat = !!documentChat;
  if (!documentChat) controller.directoryStorage = browserDirectoryStorage(
    JSON.stringify([session.baseUrl, session.email]), chatStorageId(deviceId, phone));
  controller.deferProcessDetails = true;
  controller.previewDownloads = createPreviewDownloads({ owner: downloadOwner(session), deviceId });
  return controller;
}

export function useChat(session: AuthSession, deviceId: string, active: boolean,
  options: boolean | ChatTarget = active) {
  const { selected = active, phone, drafts, documentChat } =
    typeof options === 'boolean' ? { selected: options } : options;
  // Token refresh keeps the same conversation; reconnect reads the renewed account credentials.
  const controller = useMemo(() => createController(session, deviceId, { phone, drafts, documentChat }),
    [session.baseUrl, session.email, deviceId, phone?.deviceId, drafts, documentChat]);
  useEffect(() => { if (phone) controller.setPhone(phone); }, [controller, phone]);
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot);
  useActiveChatPolicy(active, state.mode);
  const [foreground, setForeground] = useState(document.visibilityState === 'visible');
  // Backgrounding pauses polling below. Only switching devices should evict the displayed messages and previews.
  useEffect(() => { controller.setHistoryActive(selected); }, [controller, selected]);
  useEffect(() => {
    const update = () => setForeground(document.visibilityState === 'visible');
    const hide = () => setForeground(false);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', update);
    };
  }, []);
  useEffect(() => {
    // Keep the session and pending requests alive when another page or browser tab is shown.
    if (!deviceId) return;
    controller.start();
    return () => controller.stop();
  }, [deviceId, controller]);
  useEffect(() => {
    if (active && foreground && deviceId) controller.connectNow();
  }, [active, foreground, deviceId, controller]);
  useEffect(() => {
    if (!active || !foreground || (state.mode !== 'direct' && state.mode !== 'relay')) return;
    void controller.refreshSelected();
    const timer = window.setInterval(() => { void controller.refreshSelected(); }, HISTORY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [active, foreground, controller, state.mode]);
  return { controller, state, foreground };
}
