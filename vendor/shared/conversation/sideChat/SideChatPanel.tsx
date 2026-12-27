import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowUp, History, LoaderCircle, MessageCircle, Plus, RotateCw, Square } from 'lucide-react';
import { useDiffText } from '../../chat/diffText';
import type { SideChatSession } from './session';
import type { SideChatOptions } from './protocol';
import { SideChatMessages } from './SideChatMessages';
import styles from './SideChat.module.less';

type Props = SideChatOptions & { session: SideChatSession; activation: number; visible: boolean; hide?: () => void };
const RECOVERY_MS = 5000;

export function SideChatPanel(props: Props) {
  const { session, parentId, visible, connected, activation } = props;
  const t = useDiffText();
  const input = useRef<HTMLTextAreaElement>(null);
  const [history, setHistory] = useState(false);
  useEffect(() => setHistory(false), [activation]);
  useEffect(() => session.release, [session]);
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  const { messages, loading, sending, stopping, issue, draft, entries, more, unavailable } = state;
  const sideId = messages?.thread.id;
  const running = Boolean(messages?.activeTurn);
  const busy = loading || sending || stopping;
  const enabled = Boolean(connected && parentId && !unavailable);
  useEffect(() => {
    if (visible && connected) return session.activate();
  }, [session, visible, connected]);
  useEffect(() => {
    // Recover if a streamed completion was lost during a reconnect. Reads are single-flight.
    if (!visible || !connected || !running || history) return;
    const timer = window.setInterval(() => void session.read(undefined, true), RECOVERY_MS);
    return () => window.clearInterval(timer);
  }, [session, visible, connected, running, history]);
  useEffect(() => {
    if (!visible || !enabled || history) return;
    const frame = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [visible, enabled, history, sideId, activation]);
  useLayoutEffect(() => {
    const field = input.current;
    if (!visible || !field) return;
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }, [visible, history, draft]);
  const select = (id?: string) => {
    if (busy) return;
    setHistory(false);
    void session.select(id);
  };
  const send = () => {
    if (enabled && !busy && !running) void session.send(props);
  };
  const showHistory = () => {
    setHistory(true);
    void session.list();
  };
  const title = entries.find(entry => entry.id === sideId)?.name || messages?.thread.preview;
  const hint = !parentId ? t('client.sideChat.needsParent')
    : unavailable ? t('client.sideChat.unsupported') : t('client.sideChat.hint');
  const offline = !connected && t('client.desktopGuiExtras.codexDisconnectedReconnectToContinueTheConversation');
  const canStart = Boolean(sideId && !busy && enabled);
  const historyLabel = t('client.sideChat.history');
  const newLabel = t('client.sideChat.new');
  return <section aria-label={t('client.sideChat.title')} className={styles.panel} hidden={!visible}
    onKeyDown={event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (event.nativeEvent.isComposing) return;
      if (history) setHistory(false);
      else props.hide?.();
    }}>
    <header className={styles.bar}>
      {history && <button type="button" aria-label={t('client.sideChat.title')} onClick={() => setHistory(false)}>
        <ArrowLeft size={17} /></button>}
      <strong>{history ? historyLabel : title}</strong>
      {!history && <button type="button" title={historyLabel} aria-label={historyLabel}
        disabled={!enabled || busy} onClick={showHistory}><History size={17} /></button>}
      <button type="button" title={newLabel} aria-label={newLabel} disabled={!canStart} onClick={() => select()}>
        <Plus size={18} /></button>
    </header>
    {history ? <nav aria-label={historyLabel} className={styles.history}>
      {entries.map(entry => <button key={entry.id} type="button" disabled={busy || !enabled}
        aria-current={entry.id === sideId || undefined} onClick={() => select(entry.id)}>
        <MessageCircle size={16} /><span>{entry.name || t('client.sideChat.title')}</span>
        <time>{new Date(entry.updatedAt * 1000).toLocaleDateString()}</time>
      </button>)}
      {!loading && !entries.length && !issue && <p>{t('client.sideChat.empty')}</p>}
      {more && <button type="button" disabled={busy || !enabled} onClick={() => void session.list(more)}>
        {t('client.chat.loadMore')}</button>}
    </nav> : <SideChatMessages key={sideId} messages={messages} hint={hint} visible={visible}
      older={state.older} loading={busy || !enabled} onLoad={session.read} />}
    {loading && <div className={styles.status} role="status">{t('client.conversationWorkspace.loading')}</div>}
    {(offline || issue) && <div className={styles.issue} role="alert">
      {offline || (issue && t(issue))}
      {connected && issue === 'client.sideChat.openFailed' && <button type="button"
        aria-label={t('client.notes.retry')} onClick={() => void (history ? session.list() : session.refresh())}>
        <RotateCw size={15} /></button>}
    </div>}
    {!history && <div className={styles.composer}>
      <textarea ref={input} rows={1} disabled={!enabled} readOnly={sending} value={draft}
        aria-label={t('client.sideChat.placeholder')} placeholder={t('client.sideChat.placeholder')}
        onChange={event => session.draft(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') return;
          event.stopPropagation();
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing
            || event.nativeEvent.keyCode === 229) return;
          event.preventDefault();
          send();
        }} />
      {running ? <button type="button" aria-label={t('client.sideChat.stop')} disabled={stopping || !connected}
        onClick={() => void session.stop()}><Square fill="currentColor" size={13} /></button>
        : <button type="button" aria-label={t('client.sideChat.send')} disabled={!enabled || busy || !draft.trim()}
          onClick={send}>{sending ? <LoaderCircle size={17} /> : <ArrowUp size={18} />}</button>}
    </div>}
  </section>;
}
