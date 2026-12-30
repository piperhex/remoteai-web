import { Toast } from 'antd-mobile';
import { useCallback, useEffect, useState } from 'react';
import { useAccountConnection } from '../../../../shared/accounts/useAccountConnection';
import type { ConnectionEvents } from '../../../../shared/remote-chat/client/connection';
import { useAntigravityAccounts } from '../../../../shared/accounts/useAntigravityAccounts';
import { accountRouteRevision } from '../../../../shared/accounts/antigravityAccounts';
import { useClaudeAccounts } from '../../../../shared/accounts/useClaudeAccounts';
import type { OfficialAccountSource } from '../../../../shared/accounts/source';
import { uiText } from '../../../../shared/localization/uiText';
import { useAppDispatch } from '../hooks';
import { accountDeviceSelected } from '../store';
import { webChatConnection } from '../chat/webChatConnection';
import type { AuthSession, RemoteDevice } from '../types';
import { selectUsageDevice } from './remoteUsage';
import { AccountComputer } from './AccountComputer';

type DeviceSource = Exclude<OfficialAccountSource, 'codex'>;

export function useDeviceAccounts(session: AuthSession, devices: RemoteDevice[], preferred: string | null) {
  const dispatch = useAppDispatch();
  const device = selectUsageDevice(devices, preferred);
  const deviceId = device?.deviceId ?? '';
  const { baseUrl, email } = session;
  const create = useCallback((events: ConnectionEvents) => webChatConnection({ baseUrl, email }, deviceId, events),
    [baseUrl, email, deviceId]);
  const { controller, ready, revision } = useAccountConnection(create, Boolean(deviceId));
  const claude = useClaudeAccounts(controller.claudeAccounts, ready);
  const route = accountRouteRevision(device, revision);
  const antigravity = useAntigravityAccounts(controller.antigravityAccounts, ready, route);
  const [pending, setPending] = useState<{ controller: typeof controller; source: DeviceSource }>();
  const showClaude = claude.setDialog;
  const showAntigravity = antigravity.setDialog;
  useEffect(() => {
    if (!pending) return;
    if (pending.controller === controller) {
      if (!ready) return;
      const show = pending.source === 'claudeCode' ? showClaude : showAntigravity;
      show({ kind: 'login' });
    }
    setPending(undefined);
  }, [controller, pending, ready, showClaude, showAntigravity]);
  const openLogin = (source: DeviceSource) => {
    if (!deviceId) { Toast.show(uiText('client.officialAccounts.noDevice')); return; }
    if (!ready) Toast.show(uiText('client.settings.connecting'));
    setPending({ controller, source });
  };
  const online = devices.filter(device => device.online);
  const deviceSelector = device && <AccountComputer device={device} online={online}
    disabled={antigravity.busy || claude.busy} choose={id => dispatch(accountDeviceSelected(id))} />;
  const fingerprint = device && { transport: controller.modelFingerprint, ready, host: device.name || deviceId };
  return { claude, antigravity, deviceSelector, openLogin, fingerprint };
}
