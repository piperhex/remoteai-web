import { ArrowLeft, Check, ChevronLeft, Clock3, History, MessageCircle, Plus, RotateCw, X } from 'lucide-react';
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

function ModelList({ chat, mobile }: { chat: SideChatControls; mobile?: boolean }) {
  const t = useDiffText();
  return <>
    {chat.searchable && <input type="search" className={styles.search} placeholder={t('client.chat.searchModels')}
      aria-label={t('client.chat.searchModels')} value={chat.search} autoFocus={!mobile}
      onChange={event => chat.setSearch(event.target.value)} />}
    <nav aria-label={t('client.shared.chooseModel')} className={styles.history}>
      {chat.matches.map(entry => <button key={entry.model} type="button" disabled={chat.busy || !chat.enabled}
        aria-pressed={entry.model === chat.selection.model} onClick={() => chat.chooseModel(entry)}
        autoFocus={!mobile && !chat.searchable && entry.model === chat.selection.model}>
        <span title={entry.model}>{entry.displayName || entry.model}</span>
        {entry.model === chat.selection.model && <Check size={17} />}
      </button>)}
      {!chat.matches.length && <p>{t('client.chat.noModelsFound')}</p>}
    </nav>
  </>;
}

function Header({ chat, close }: { chat: SideChatControls; close?: () => void }) {
  const t = useDiffText();
  const historyLabel = t('client.sideChat.history');
  const newLabel = t('client.sideChat.new');
  const section = chat.page === 'models' ? t('client.shared.chooseModel') : historyLabel;
  const title = chat.page === 'chat' ? chat.title || (close ? t('client.sideChat.title') : '') : section;
  return <header className={styles.bar}>
    {chat.page !== 'chat' && <button type="button" className={styles.back}
      aria-label={t('client.app.goBackOneLevel')} onClick={chat.back}>
      {close ? <ChevronLeft size={19} /> : <ArrowLeft size={18} />}</button>}
    <strong>{title}</strong>
    {chat.page === 'chat' && <button type="button" title={historyLabel} aria-label={historyLabel}
      disabled={!chat.enabled || chat.busy} onClick={chat.openHistory}>
      {close ? <Clock3 size={19} /> : <History size={17} />}</button>}
    {chat.page !== 'models' && <button type="button" title={newLabel} aria-label={newLabel}
      disabled={!chat.canStart} onClick={() => chat.select()}><Plus size={close ? 21 : 18} /></button>}
    {close && <button type="button" className={styles.close}
      aria-label={t('client.mobile.close', { value1: title })} onClick={close}><X size={20} /></button>}
  </header>;
}

export function SideChatPanel(props: Props) {
  const { session, visible, connected, hide, loadImage, mobile } = props;
  const chat = useSideChat(props);
  const t = useDiffText();
  const { messages, loading, older } = chat.state;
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
    {chat.page === 'models' && <ModelList chat={chat} mobile={mobile} />}
    {chat.page === 'chat' && <ImageAiContext.Provider value={null}>
      <ChatImageContext.Provider value={preview}>
        <SideChatMessages key={chat.sideId} messages={messages} hint={t(chat.hint)} visible={visible} mobile={mobile}
          older={older} loading={chat.busy || !chat.enabled} onLoad={session.read} />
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
