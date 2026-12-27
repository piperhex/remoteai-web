import { useLayoutEffect, useRef } from 'react';
import { MessageCirclePlus } from 'lucide-react';
import { useDiffText } from '../../chat/diffText';
import { CopyButton } from '../CopyButton';
import { RichText } from '../RichText';
import { requestErrorDetails } from '../requestError';
import type { Conversation, Item, Turn } from '../types';
import styles from './SideChat.module.less';

function Message({ item, active }: { item: Item; active: boolean }) {
  if (item.type === 'userMessage') {
    const question = item.content?.map(part => typeof part === 'string' ? part : part.text).join('');
    return question ? <div className={styles.question}>{question}</div> : null;
  }
  if (item.type !== 'agentMessage' || !item.text) return null;
  return <div className={styles.answer}>
    <RichText text={item.text} streaming={active} trailing={active ? undefined : <CopyButton text={item.text} />} />
  </div>;
}

function Exchange({ turn, active }: { turn: Turn; active: boolean }) {
  const t = useDiffText();
  return <article className={styles.exchange}>
    {turn.items.map(item => <Message key={item.id} item={item} active={active} />)}
    {turn.status === 'interrupted' && <div className={styles.status}>{t('client.chat.stopped')}</div>}
    {turn.status === 'failed' && <div className={styles.issue} role="alert">
      {turn.error ? requestErrorDetails(turn.error) : t('client.sideChat.sendFailed')}
    </div>}
  </article>;
}

interface Props {
  messages?: Conversation;
  visible: boolean;
  loading: boolean;
  hint: string;
  older?: string | null;
  onLoad: (cursor: string) => Promise<void>;
}

export function SideChatMessages({ messages, older, hint, visible, onLoad, loading }: Props) {
  const t = useDiffText();
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const anchor = useRef<number>();
  const turns = messages?.turns;
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || !visible) return;
    if (anchor.current !== undefined && !loading) {
      node.scrollTop = node.scrollHeight - anchor.current;
      anchor.current = undefined;
    } else if (follow.current) node.scrollTop = node.scrollHeight;
  }, [turns, loading, visible]);
  if (!turns?.length) return <div className={styles.intro}>
    <MessageCirclePlus size={30} strokeWidth={1.6} />
    <strong>{t('client.sideChat.title')}</strong>
    <p>{hint}</p>
  </div>;
  return <div className={styles.messages} ref={scroller} role="log" aria-label={t('client.sideChat.title')}
    onScroll={event => {
      const node = event.currentTarget;
      follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
    }}>
    {older && <button type="button" className={styles.older} disabled={loading} onClick={() => {
      const node = scroller.current!;
      anchor.current = node.scrollHeight - node.scrollTop;
      void onLoad(older);
    }}>{t('client.chat.loadEarlierMessages')}</button>}
    {turns.map(turn => <Exchange key={turn.id} turn={turn} active={messages?.activeTurn === turn.id} />)}
    {messages?.activeTurn && <div className={styles.status} role="status">{t('client.sideChat.replying')}</div>}
  </div>;
}
