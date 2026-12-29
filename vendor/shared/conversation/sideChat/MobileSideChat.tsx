import { createContext, useMemo } from 'react';
import { useDiffText } from '../../chat/diffText';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { SideChatPanel } from './SideChatPanel';
import { SideChatSessions } from './session';
import type { SideChatOptions } from './protocol';
import styles from './SideChat.module.less';

export const MobileSideChatContext = createContext<SideChatOptions | undefined>(undefined);

export function MobileSideChat({ options, open, close }: {
  options: SideChatOptions; open: boolean; close: () => void;
}) {
  const t = useDiffText();
  const sessions = useMemo(() => new SideChatSessions(options.client), [options.client]);
  const id = options.parentId ?? '';
  return <AdaptiveSheet open={open} title={t('client.sideChat.title')} onClose={close} hideMobileHeader
    presentation="bottom" className={styles.sheet}>
    <SideChatPanel key={id} {...options} session={sessions.get(id)} mobile visible={open} hide={close} />
  </AdaptiveSheet>;
}
