import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { Spin } from 'antd';
import { useLanguage } from '../../localization/browserClient';
import AndroidWorkspace from '../AndroidWorkspace';
import { label } from '../model';
import type { AndroidClient } from '../protocol';
import { GuestPort } from './channel';
import styles from '../workspace.module.less';

interface Props {
  id: string;
  read?: AndroidClient['read'];
  promptShown?: (ticket: string) => void;
}

export default function Detached({ id, read, promptShown }: Props) {
  useLanguage();
  const guest = useMemo(() => new GuestPort(id, read), [id, read]);
  const snapshot = useSyncExternalStore(guest.subscribe, guest.snapshot);
  useEffect(() => guest.connect(), [guest]);
  return <div style={{ height: '100dvh', overflow: 'hidden' }}>
    {guest.scope ? <AndroidWorkspace key={guest.epoch} scope={guest.scope}
      windows={{ guest, promptShown }} source={{ client: guest.client }}
      computers={[]} chooseComputer={guest.back} onBack={guest.back} /> :
      <div className={styles.empty} role="status" style={{ height: '100%' }}>
        {!snapshot.failure && <Spin />}
        <span>{label(snapshot.failure ?? 'dockWaiting')}</span>
      </div>}
  </div>;
}
