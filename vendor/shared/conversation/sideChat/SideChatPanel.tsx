import { useContext } from 'react';
import { ArrowLeft, ChevronLeft, Clock3, History, MessageCircle, Plus, RotateCw, X } from 'lucide-react';
import { ToolDetailsContext } from '../../chat/DeferredToolDetails';
import { ImageAiContext } from '../../chat/ImageAiContext';
import { useDiffText } from '../../chat/diffText';
import { ChatImageContext } from '../../remote-chat/views/ChatImage';
import type { NativeFileDrop } from '../../remote-chat/views/composerProps';
import { SideChatMessages } from './SideChatMessages';
import { SideChatComposer } from './SideChatComposer';
import { useSideChat, type SideChatControls, type SideChatView } from './useSideChat';
import styles from './SideChat.module.less';

export interface SideChatBrowserOptions {
  readClipboardImages?: () => Promise<File[]>;
  nativeFileDrop?: NativeFileDrop;
}

type Props = SideChatView & SideChatBrowserOptions & { mobile?: boolean; hide?: () => void };

function HistoryList({ chat }: { chat: SideChatControls }) {
  const t = useDiffText();
  const { entries, more, loading, issue } = chat.state;
  return <nav aria-label={t('client.sideChat.history')} className={styles.history}>
    {entries.map(entry => <button key={entry.id} type="button" disabled={chat.busy || !chat.enabled}
      aria-current={entry.id === chat.sideId || undefined} onClick={() => chat.select(entry.id)}>
      <MessageCircle size={16} /><span>{entry.name || t('client.sideChat.title')}</span>
      <time>{new Date(entry.updatedAt * 1000).toLocaleDateString()}</time>
    </button>)}
    {!loading && !entries.length && !issue && <p>{t('client.sideChat.empty')}</p>}
    {more && <button type="button" disabled={chat.busy || !chat.enabled}
      onClick={() => void chat.session.list(more)}>{t('client.chat.loadMore')}</button>}
  </nav>;
}

function Header({ chat, close }: { chat: SideChatControls; close?: () => void }) {
  const t = useDiffText();
  const historyLabel = t('client.sideChat.history');
  const newLabel = t('client.sideChat.new');
  const title = chat.page === 'chat' ? chat.title || (close ? t('client.sideChat.title') : '') : historyLabel;
  return <header className={styles.bar}>
    {chat.page !== 'chat' && <button type="button" className={styles.back}
      aria-label={t('client.app.goBackOneLevel')} onClick={chat.back}>
      {close ? <ChevronLeft size={19} /> : <ArrowLeft size={18} />}</button>}
    <strong>{title}</strong>
    {chat.page === 'chat' && <button type="button" title={historyLabel} aria-label={historyLabel}
      disabled={!chat.enabled || chat.busy} onClick={chat.openHistory}>
      {close ? <Clock3 size={19} /> : <History size={17} />}</button>}
    <button type="button" title={newLabel} aria-label={newLabel}
      disabled={!chat.canStart} onClick={() => chat.select()}><Plus size={close ? 21 : 18} /></button>
    {close && <button type="button" className={styles.close}
      aria-label={t('client.mobile.close', { value1: title })} onClick={close}><X size={20} /></button>}
  </header>;
}

export function SideChatPanel(props: Props) {
  const { visible, connected, hide, loadImage, mobile } = props;
  const { load, active } = useContext(ToolDetailsContext);
  const chat = useSideChat(props);
  const t = useDiffText();
  const { loading } = chat.state;
  const preview = loadImage ? { threadId: chat.sideId ?? null, ready: connected, load: loadImage } : null;
  return <section aria-label={t('client.sideChat.title')} className={styles.panel} hidden={!visible}
    data-mobile={mobile || undefined} onKeyDown={event => {
      if (event.key !== 'Escape' || (event.target as Element).closest('dialog[open]')) return;
      event.stopPropagation();
      if (event.nativeEvent.isComposing) return;
      if (chat.page !== 'chat') chat.back();
      else hide?.();
    }}>
    <Header chat={chat} close={mobile ? hide : undefined} />
    {chat.page === 'history' && <HistoryList chat={chat} />}
    {chat.page === 'chat' && <ImageAiContext.Provider value={null}>
      <ChatImageContext.Provider value={preview}>
        <ToolDetailsContext.Provider value={{ load, active: active && visible && connected }}>
          <SideChatMessages key={chat.sideId} chat={chat} visible={visible} mobile={mobile} />
        </ToolDetailsContext.Provider>
      </ChatImageContext.Provider>
    </ImageAiContext.Provider>}
    {loading && <div className={styles.status} role="status">{t('client.conversationWorkspace.loading')}</div>}
    {chat.problem && <div className={styles.issue} role="alert">
      {t(chat.problem)}
      {chat.retry && <button type="button" aria-label={t('client.notes.retry')} onClick={chat.retry}>
        <RotateCw size={15} /></button>}
    </div>}
    {chat.page === 'chat' && <SideChatComposer {...props} chat={chat} />}
  </section>;
}
