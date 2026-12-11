import { useCallback } from 'react';
import type { AuthSession, RemoteDevice } from '../types';
import type { ConnectionEvents } from '../../../../shared/remote-chat/client/connection';
import { RemoteDesktopPage } from '../../../../shared/remote-desktop/views/RemoteDesktopPage';
import { useComputerListRefresh } from './useComputerListRefresh';
import { webChatConnection } from './webChatConnection';
import { apiJson } from '../api';
import { sendDeviceAction, type DesktopDeviceActions } from '../../../../shared/remote-desktop/deviceActions';
import { readScreenPower } from '../../../../shared/remote-desktop/screenControl';

const actions: DesktopDeviceActions = {
  read: (id, signal) => readScreenPower(apiJson, id, signal),
  run: (id, action, signal) => sendDeviceAction(apiJson, id, action, signal),
};

export default function WebRemoteDesktopPage({ session, devices }: { session: AuthSession; devices: RemoteDevice[] }) {
  const directory = useComputerListRefresh();
  const { baseUrl, email } = session;
  const connect = useCallback((deviceId: string, events: ConnectionEvents) =>
    webChatConnection({ baseUrl, email }, deviceId, events), [baseUrl, email]);
  return <RemoteDesktopPage devices={devices} directory={directory} connect={connect} actions={actions} />;
}
