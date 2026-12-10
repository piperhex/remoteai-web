import { useContext, useMemo } from 'react';
import { BrowserNavigationContext } from '../../../../shared/browser/BrowserNavigationProvider';
import { enqueueMailAttachment } from '../../../../shared/downloads/mailAttachments';
import { createMailboxClient, requireSecureMailServer } from '../../../../shared/mailbox/client';
import { browserMailboxCache } from '../../../../shared/mailbox/browserCache';
import { MailboxPage } from '../../../../shared/mailbox/MailboxPage';
import { authorizedFetch, webMailboxScope } from '../api';
import type { AuthSession } from '../types';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { useChatViewport } from '../chat/useChatViewport';

const openUrl = async (url: string) => { window.open(url, '_blank', 'noopener,noreferrer'); };

export function WebMailbox({ session, onBack }: { session: AuthSession; onBack: () => void }) {
  const browser = useContext(BrowserNavigationContext);
  const { baseUrl } = session;
  const scope = webMailboxScope(session);
  const cache = useMemo(() => browserMailboxCache(scope), [scope]);
  const desktop = useDesktopLayout();
  useChatViewport(!desktop);
  const client = useMemo(() => createMailboxClient(async (path, method, body) => {
    requireSecureMailServer(baseUrl);
    const response = await authorizedFetch(path, { method, body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', redirect: 'error', timeoutMs: 60_000 }, current => {
      if (!scope || webMailboxScope(current) !== scope) throw new Error('client.mail.signIn');
    });
    if (response.status === 204) return;
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.code ?? payload?.message ?? 'client.mail.failed');
    return payload;
  }), [baseUrl, scope]);
  const openConnectionUrl = async (url: string) => {
    if (!browser) throw new Error('Browser unavailable');
    browser.openWebsite(url, { resolved: true });
  };
  return <MailboxPage key={scope} client={client} cache={cache} openUrl={openUrl}
    openConnectionUrl={openConnectionUrl} onBack={onBack}
    downloadAttachment={(message, file) => enqueueMailAttachment(scope, message, file)} />;
}
