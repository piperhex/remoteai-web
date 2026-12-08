import { Pin, PinOff } from 'lucide-react';
import type { ReactElement } from 'react';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import styles from './DiscoveryCard.module.less';

interface Props {
  children: ReactElement;
  name: string;
  pinned: boolean;
  actionLabel: string;
  onToggle: () => void;
}

export function DiscoveryCard({ children, name, pinned, actionLabel, onToggle }: Props) {
  const MenuIcon = pinned ? PinOff : Pin;
  return <ThreadContextMenu overlayClassName={styles.menu} menu={{ items: [{
    key: 'pin', icon: <MenuIcon size={16} />, label: actionLabel, onClick: onToggle,
  }] }}>
    <div className={styles.group} role="group" aria-label={name}>
      {children}
      <button className={styles.pin} type="button" aria-label={actionLabel} title={actionLabel}
        aria-pressed={pinned} onClick={onToggle}>
        <Pin size={15} aria-hidden="true" />
      </button>
    </div>
  </ThreadContextMenu>;
}
