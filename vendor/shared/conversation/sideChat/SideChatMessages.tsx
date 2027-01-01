import { useLayoutEffect, useRef } from 'react';
import { MessageCircleMore, MessageCirclePlus, Shield } from 'lucide-react';
import { itemImageSources } from '../../chat/imageSources';
import { ConversationImageGallery } from '../../chat/ImageGallery';
import { messageContent } from '../../chat/messageDetails';
import { ChatImage } from '../../remote-chat/views/ChatImage';
import { ChatApproval } from '../../remote-chat/views/ChatApproval';
import { useDiffText } from '../../chat/diffText';
import { CopyButton } from '../CopyButton';
import { RichText } from '../RichText';
import { requestErrorDetails } from '../requestError';
import type { Item, Turn } from '../types';
import type { SideChatControls } from './useSideChat';
import { sideChatGroups } from './process';
import { SideChatProcess } from './SideChatProcess';
import styles from './SideChat.module.less';

function Message({ item, active }: { item: Item; active: boolean }) {
  const t = useDiffText();
  if (item.type === 'userMessage') {
    const question = messageContent(item);
    const images = itemImageSources(item);
    return <>
      {!!images.length && <div className={styles.sentImages}>{images.map((source, index) =>
        <ChatImage key={index} source={source} thumbnail mobileTapToClose
          description={t('client.chat.image')} />)}</div>}
      {question && <div className={styles.question}>{question}</div>}
    </>;
  }
  if (item.type !== 'agentMessage' || !item.text) return null;
  return <div className={styles.answer}>
    <RichText text={item.text} streaming={active} trailing={active ? undefined : <CopyButton text={item.text} />} />
  </div>;
}

function Exchange({ turn, active }: { turn: Turn; active: boolean }) {
  const t = useDiffText();
  return <article className={styles.exchange}>
    {sideChatGroups(turn).map(({ type, items }) => type === 'work'
      ? <SideChatProcess key={items[0].id} items={items} turn={turn} />
      : <Message key={items[0].id} item={items[0]} active={active} />)}
    {turn.status === 'interrupted' && <div className={styles.status}>{t('client.chat.stopped')}</div>}
    {turn.status === 'failed' && <div className={styles.issue} role="alert">
      {turn.error ? requestErrorDetails(turn.error) : t('client.sideChat.sendFailed')}
    </div>}
  </article>;
}

interface Props {
  chat: SideChatControls;
  visible: boolean;
  mobile?: boolean;
}

export function SideChatMessages({ chat, visible, mobile }: Props) {
  const t = useDiffText();
  const { messages, approvals, older } = chat.state;
  const loading = chat.busy || !chat.enabled;
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const anchor = useRef<number>();
  const turns = messages?.turns;
  const Icon = mobile ? MessageCircleMore : MessageCirclePlus;
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || !visible) return;
    if (anchor.current !== undefined && !loading) {
      node.scrollTop = node.scrollHeight - anchor.current;
      anchor.current = undefined;
    } else if (follow.current) node.scrollTop = node.scrollHeight;
  }, [turns, approvals, loading, visible]);
  if (!turns?.length) return <div className={styles.intro}>
    <Icon size={30} strokeWidth={1.6} />
    <strong>{t('client.sideChat.title')}</strong>
    <p>{t(chat.hint)}</p>
  </div>;
  return <div className={styles.messages} ref={scroller} role="log" aria-label={t('client.sideChat.title')}
    onScroll={event => {
      const node = event.currentTarget;
      follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
    }}>
    {older && <button type="button" className={styles.older} disabled={loading} onClick={() => {
      const node = scroller.current!;
      anchor.current = node.scrollHeight - node.scrollTop;
      void chat.session.read(older);
    }}>{t('client.chat.loadEarlierMessages')}</button>}
    <ConversationImageGallery turns={turns}>
      {turns.map(turn => <Exchange key={turn.id} turn={turn} active={messages?.activeTurn === turn.id} />)}
    </ConversationImageGallery>
    {!!approvals.length && <div className={styles.approvals}>
      {approvals.map(event => <ChatApproval key={event.id} event={event}
        icon={mobile && <Shield size={17} aria-hidden="true" />}
        ready={chat.enabled} respond={chat.session.respond} />)}
    </div>}
    {chat.running && !approvals.length &&
      <div className={styles.status} role="status">{t('client.sideChat.replying')}</div>}
  </div>;
}
