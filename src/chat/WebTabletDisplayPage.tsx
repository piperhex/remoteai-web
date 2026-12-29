import { useCallback } from 'react';
import type { AuthSession, RemoteDevice } from '../types';
import type { ConnectionEvents } from '../../../../shared/remote-chat/client/connection';
import { TabletDisplayPage } from '../../../../shared/remote-desktop/views/TabletDisplayPage';
import { webChatConnection } from './webChatConnection';

export default function WebTabletDisplayPage({ session, devices, phones, refresh, onBack }: {
  session: AuthSession; devices: RemoteDevice[]; phones: RemoteDevice[]; refresh: () => void; onBack: () => void;
}) {
  const { baseUrl, email } = session;
  const connect = useCallback((deviceId: string, events: ConnectionEvents) =>
    webChatConnection({ baseUrl, email }, deviceId, events), [baseUrl, email]);
  return <TabletDisplayPage key={JSON.stringify([baseUrl, email])}
    devices={devices} connect={connect} phones={phones} refresh={refresh} onBack={onBack} />;
}
