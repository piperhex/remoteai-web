import { useMemo } from 'react';
import { createMailboxClient, requireSecureMailServer } from '../../../../shared/mailbox/client';
import { MailboxPage } from '../../../../shared/mailbox/MailboxPage';
import { authorizedFetch } from '../api';
import type { AuthSession } from '../types';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { useChatViewport } from '../chat/useChatViewport';

const openUrl = async (url: string) => { window.open(url, '_blank', 'noopener,noreferrer'); };

export function WebMailbox({ session, onBack }: { session: AuthSession; onBack: () => void }) {
  const { baseUrl, email } = session;
  const desktop = useDesktopLayout();
  useChatViewport(!desktop);
  const client = useMemo(() => createMailboxClient(async (path, method, body) => {
    requireSecureMailServer(baseUrl);
    const response = await authorizedFetch(path, { method, body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', redirect: 'error', timeoutMs: 60_000 }, current => {
      if (current?.baseUrl !== baseUrl || current.email !== email) throw new Error('client.mail.signIn');
    });
    if (response.status === 204) return;
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.code ?? payload?.message ?? 'client.mail.failed');
    return payload;
  }), [baseUrl, email]);
  return <MailboxPage client={client} openUrl={openUrl} onBack={onBack} />;
}
