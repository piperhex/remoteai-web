import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCirclePlus } from 'lucide-react';
import { useDiffText } from '../../chat/diffText';
import { useWorkspaceLauncher } from '../../chat/workspaceLaunchers';
import { useWorkspaceDrawerTab, WorkspaceDrawerContext } from '../../chat/workspaceDrawer';
import type { SideChatOptions } from './protocol';
import { SideChatPanel, type SideChatBrowserOptions } from './SideChatPanel';
import { SideChatSessions } from './session';

const icon = <MessageCirclePlus size={16} />;
const tabId = 'sideChat';

/** The workspace owns the draft cache. A different computer or main chat never reuses the current session. */
export function SideChatWorkspace(props: SideChatOptions & SideChatBrowserOptions) {
  const t = useDiffText();
  const [activation, setActivation] = useState(0);
  const present = activation > 0;
  const workspace = useContext(WorkspaceDrawerContext);
  const sessions = useMemo(() => new SideChatSessions(props.client), [props.client]);
  const tab = useWorkspaceDrawerTab({
    tab: { id: tabId, title: t('client.sideChat.title'), icon, closeOnDismiss: true },
    active: Boolean(workspace?.active), present,
  });
  const openTab = workspace?.tabs.open;
  const open = useCallback(() => {
    setActivation(value => value + 1);
    openTab?.(tabId);
  }, [openTab]);
  useWorkspaceLauncher({ id: 'sideChat', tabId, enabled: true, open });
  useEffect(() => {
    if (!workspace?.active || !openTab) return;
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey || event.metaKey
        || !event.ctrlKey || !event.altKey || event.code !== 'KeyS') return;
      event.preventDefault();
      open();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [workspace?.active, openTab, open]);
  if (!present || !tab.host) return null;
  return createPortal(<SideChatPanel key={props.parentId ?? ''} {...props} session={sessions.get(props.parentId ?? '')}
    activation={activation} visible={tab.visible} hide={tab.hide} />, tab.host);
}
