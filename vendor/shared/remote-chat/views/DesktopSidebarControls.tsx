import { Button, Segmented } from 'antd';
import type { ReactNode } from 'react';
import { Layers, RefreshCw, Search, SquarePen } from 'lucide-react';
import { useGrouping } from '../../chat/groups/context';
import { useCliGui } from '../../cli-gui/context';
import { FocusModeButton, type GuiFocusMode } from '../../conversation/FocusModeButton';
import navigation from '../../conversation/GuiNavigation.module.less';
import styles from '../../conversation/styles.module.less';
import { t } from '../../localization/browserClient';
import type { ChatController, ChatState } from './types';

interface Props {
  state: ChatState;
  controller: ChatController;
  focusMode?: GuiFocusMode;
  newChat: () => void;
  searchOpen: boolean;
  toggleSearch: () => void;
  refresh: () => void;
  refreshing: boolean;
  children?: ReactNode;
}

export function DesktopSidebarControls({ state, controller, focusMode, newChat,
  searchOpen, toggleSearch, refresh, refreshing, children }: Props) {
  const grouping = useGrouping();
  const cli = useCliGui();
  return <div className="chat-desktop-sidebar-controls">
    <header className={`chat-sidebar-heading ${styles.sidebarHeading}`}>
      <h2 className={styles.sidebarTitle}>{t('client.agentHub.title')}</h2>
      <div className={styles.sidebarActions}>
        <Button type="text" size="small" icon={<Layers size={15} />}
          aria-label={t('client.groups.manage')} onClick={grouping?.openManager} />
        {focusMode && <FocusModeButton {...focusMode} />}
        <Button type="text" size="small" icon={<RefreshCw size={15} />}
          aria-label={t('client.chat.refreshChats')} disabled={!state.ready} loading={refreshing} onClick={refresh} />
        <Button type="text" size="small" icon={<Search size={15} />} aria-expanded={searchOpen}
          aria-label={t('client.chat.searchChats')} disabled={!searchOpen && !state.ready} onClick={toggleSearch} />
      </div>
    </header>
    <nav className={navigation.navigation} aria-label={t('client.workspaceSettings.codexGuiNavigation')}>
      <button type="button" disabled={state.sending || cli?.state.busy} onClick={newChat}>
        <SquarePen size={18} strokeWidth={1.6} aria-hidden="true" />
        <span>{t('client.workspaceSettings.newConversation')}</span>
      </button>
      {children}
    </nav>
    <Segmented block size="small" className={styles.threadFilter} aria-label={t('client.chat.chatList')}
      value={state.archived ? 'archived' : 'recent'} disabled={!state.ready || state.loading}
      options={[{ label: t('client.chat.recent'), value: 'recent' },
        { label: t('client.mobile.archived'), value: 'archived' }]}
      onChange={value => void controller.list({ archived: value === 'archived' })} />
  </div>;
}
