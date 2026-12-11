import { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Toast } from 'antd-mobile';
import { requireSecureMailServer } from '../../../../shared/mailbox/client';
import type { InboxUnread } from '../../../../shared/mailbox/inboxUnread';
import { t } from '../../../../shared/localization/browserClient';
import { authorizedFetch, getActiveSession, webMailboxScope } from '../api';
import { enableMailPush, mailBinding, mailWorker, registration, supportsMailPush } from './mailPush';

const route = '/api/mailbox/notifications';
export function useMailPush(scope: string, unread: InboxUnread | undefined, open: () => void) {
  const [setup, setSetup] = useState<{ scope: string; key: string; worker: ServiceWorkerRegistration }>();
  const [enabled, setEnabled] = useState('');
  const [busy, setBusy] = useState(false);
  const current = useCallback(() => !!scope && webMailboxScope(getActiveSession()) === scope, [scope]);
  const register = useCallback(async (body: object) => {
    const response = await authorizedFetch(route, { method: 'POST', redirect: 'error', body: JSON.stringify(body) },
      () => { if (!current()) throw new Error('client.mail.signIn'); });
    if (!response.ok) throw new Error('client.mail.unavailable');
    return response.json() as Promise<{ id: string }>;
  }, [current]);
  useEffect(() => {
    if (!scope || !supportsMailPush()) return;
    let active = true;
    let pending = false;
    const prepare = async () => {
      if (pending || document.hidden || !current()) return;
      pending = true;
      try {
        const session = getActiveSession();
        if (!session) return;
        requireSecureMailServer(session.baseUrl);
        const response = await authorizedFetch(route, { redirect: 'error' });
        if (!response.ok) return;
        const { webKey: key } = await response.json() as { webKey: string };
        if (!key || !active) return;
        const worker = await mailWorker();
        if (!active || !current()) return;
        const ready = { scope, key, worker };
        setSetup(ready);
        const saved = await registration();
        if (!active || !current()) return;
        const canRestore = Notification.permission === 'granted' && saved?.binding === mailBinding(scope);
        const restored = canRestore && await enableMailPush({ ...ready, current, register })
          .then(() => true, () => false);
        if (active && current()) setEnabled(restored ? scope : '');
      } catch { /* Retry when this tab returns to the foreground. */ }
      finally { pending = false; }
    };
    void prepare();
    document.addEventListener('visibilitychange', prepare);
    return () => { active = false; document.removeEventListener('visibilitychange', prepare); };
  }, [scope, current, register]);
  useEffect(() => {
    if (!scope || !supportsMailPush()) return;
    const binding = mailBinding(scope);
    const url = new URL(location.href);
    if (url.searchParams.has('mailNotice')) {
      if (url.searchParams.get('mailNotice') === binding) open();
      url.searchParams.delete('mailNotice');
      history.replaceState(history.state, '', url);
    }
    const receive = (event: MessageEvent) => {
      if (event.data?.data?.account !== binding || !current()) return;
      if (event.data.type === 'mail-open') open();
      if (['mail-open', 'mail-arrived'].includes(event.data.type)) void unread?.refresh();
    };
    navigator.serviceWorker.addEventListener('message', receive);
    return () => navigator.serviceWorker.removeEventListener('message', receive);
  }, [scope, current, open, unread]);

  if (!setup || setup.scope !== scope || enabled === scope) return null;
  const enable = async () => {
    setBusy(true);
    try {
      if (await Notification.requestPermission() !== 'granted') {
        Toast.show({ content: t('client.mobile.notificationsUnavailableCheckSystemNotificationSettings') });
        return;
      }
      await enableMailPush({ ...setup, current, register });
      if (current()) setEnabled(scope);
    } catch { Toast.show({ content: t('client.mail.unavailable') }); }
    finally { setBusy(false); }
  };
  const label = t('client.hostedNotifications.enable');
  return <button type="button" className="mail-secondary" title={label} aria-label={label} disabled={busy}
    onClick={() => void enable()}><Bell size={16} /></button>;
}
