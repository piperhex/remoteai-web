import { useContext, useMemo, type ReactNode } from 'react';
import { BrowserNavigationContext } from '../../../../shared/browser/BrowserNavigationProvider';
import { enqueueMailAttachment } from '../../../../shared/downloads/mailAttachments';
import { createMailboxClient, requireSecureMailServer, type MailboxClient } from '../../../../shared/mailbox/client';
import { browserMailboxCache } from '../../../../shared/mailbox/browserCache';
import { MailboxPage } from '../../../../shared/mailbox/MailboxPage';
import { authorizedFetch, webMailboxScope } from '../api';
import type { AuthSession } from '../types';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { useChatViewport } from '../chat/useChatViewport';

const openUrl = async (url: string) => { window.open(url, '_blank', 'noopener,noreferrer'); };

export function useWebMailboxClient(session: AuthSession | null) {
  const baseUrl = session?.baseUrl;
  const scope = webMailboxScope(session);
  return useMemo(() => baseUrl && scope ? createMailboxClient(async (path, method, body) => {
    requireSecureMailServer(baseUrl);
    const response = await authorizedFetch(path, { method, body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', redirect: 'error', timeoutMs: 60_000 }, current => {
      if (!scope || webMailboxScope(current) !== scope) throw new Error('client.mail.signIn');
    });
    if (response.status === 204) return;
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.code ?? payload?.message ?? 'client.mail.failed');
    return payload;
  }) : undefined, [baseUrl, scope]);
}

export function WebMailbox({ session, client, onBack, notificationAction }: {
  session: AuthSession; client: MailboxClient; onBack: () => void; notificationAction?: ReactNode;
}) {
  const browser = useContext(BrowserNavigationContext);
  const scope = webMailboxScope(session);
  const cache = useMemo(() => browserMailboxCache(scope), [scope]);
  const desktop = useDesktopLayout();
  useChatViewport(!desktop);
  const openConnectionUrl = async (url: string) => {
    if (!browser) throw new Error('Browser unavailable');
    browser.openWebsite(url, { resolved: true });
  };
  return <MailboxPage key={scope} client={client} cache={cache} openUrl={openUrl}
    notificationAction={notificationAction} openConnectionUrl={openConnectionUrl} onBack={onBack}
    downloadAttachment={(message, file) => enqueueMailAttachment(scope, message, file)} />;
}
