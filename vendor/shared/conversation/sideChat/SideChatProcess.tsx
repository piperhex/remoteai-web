import { useState } from 'react';
import { ChevronRight, CircleAlert, FilePen, Image, SquareTerminal, Wrench } from 'lucide-react';
import { useDiffText } from '../../chat/diffText';
import { useToolSummary } from '../../chat/useToolSummary';
import { ChatToolContent } from '../../remote-chat/views/ChatToolContent';
import { DetailsContext } from '../detailsContext';
import { RichText } from '../RichText';
import type { Item, Turn } from '../types';
import { processText, sideActivity, useSideProcess } from './process';
import styles from './SideChat.module.less';

const icons: Record<string, typeof Wrench> = {
  commandExecution: SquareTerminal, fileChange: FilePen, imageView: Image,
};

function Activity({ source, inspect }: { source: Item; inspect: () => void }) {
  const t = useDiffText();
  const [expanded, setExpanded] = useState(false);
  const { item, onLoad } = useToolSummary(source);
  const { title, failed, expandable } = sideActivity(item, t);
  const Icon = icons[item.type] ?? Wrench;
  const label = <>
    <Icon size={15} aria-hidden className={failed ? styles.failed : undefined} />
    <span>{title}</span>
  </>;
  if (!expandable) return <div className={styles.activity}>{label}</div>;
  return <div>
    <button type="button" className={styles.activity} aria-expanded={expanded} onClick={() => {
      inspect();
      setExpanded(!expanded);
    }}>{label}<ChevronRight size={15} aria-hidden /></button>
    {expanded && <div className={styles.detail}>
      <DetailsContext.Provider value={null}>
        <ChatToolContent item={source} onLoad={onLoad} />
      </DetailsContext.Provider>
    </div>}
  </div>;
}

export function SideChatProcess({ items, turn }: { items: Item[]; turn: Turn }) {
  const t = useDiffText();
  const process = useSideProcess(items, turn);
  if (process.standalone) return <Activity source={items[0]} inspect={process.inspect} />;
  return <div className={styles.process}>
    <button type="button" className={styles.processToggle} aria-expanded={process.expanded}
      aria-label={t('client.chat.viewActivityActions', { value1: items.length })} onClick={process.toggle}>
      {t(process.running ? 'client.chat.working' : 'client.chat.activity')}
      <span>{items.length}</span>
      {process.failed && <CircleAlert size={14} className={styles.failed} aria-label={t('client.taskReview.failed')} />}
      <ChevronRight size={15} aria-hidden />
    </button>
    {process.expanded && <div className={styles.steps}>
      {items.map(item => {
        const text = processText(item);
        return text ? <div key={item.id} className={styles.comment}>
          <RichText text={text} streaming={process.running} />
        </div> : <Activity key={item.id} source={item} inspect={process.inspect} />;
      })}
    </div>}
  </div>;
}
