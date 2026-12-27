import { useMemo } from 'react';
import WebhookPage from '../../../../shared/webhooks/WebhookPage';
import { settingsPath, webhookClient } from '../../../../shared/webhooks/protocol';
import { isAndroidDevice } from '../../../../shared/remote-chat/devices';
import { authorizedFetch } from '../api';
import { useComputerListRefresh } from '../chat/useComputerListRefresh';
import { useAppSelector } from '../hooks';
import type { AuthSession } from '../types';

interface Props {
  session: AuthSession;
  onBack: () => void;
  onOpenThread: (deviceId: string, threadId: string) => void;
}

const owner = (session: AuthSession | null) =>
  session ? JSON.stringify([session.baseUrl, session.profile?.id || session.email]) : '';

export default function Webhooks({ session, onBack, onOpenThread }: Props) {
  const { devices, accountDeviceId } = useAppSelector(state => state.data);
  const deviceRefresh = useComputerListRefresh();
  const scope = owner(session);
  const baseUrl = session.baseUrl;
  const clientFor = useMemo(() => (deviceId: string) => webhookClient(baseUrl, async request => {
    const response = await authorizedFetch(settingsPath(deviceId), {
      method: request ? 'POST' : 'GET', body: request && JSON.stringify(request),
      cache: 'no-store', redirect: 'error', timeoutMs: 35_000,
    }, current => {
      if (owner(current) !== scope) throw new Error('account_changed');
    });
    const data: unknown = await response.json().catch(() => undefined);
    return { status: response.status, data };
  }), [baseUrl, scope]);
  return <WebhookPage key={scope} devices={devices.filter(device => !isAndroidDevice(device))}
    initialDeviceId={accountDeviceId ?? undefined} deviceRefresh={deviceRefresh}
    clientFor={clientFor} onBack={onBack} onOpenThread={onOpenThread} />;
}
