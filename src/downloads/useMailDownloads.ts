import { useEffect } from 'react';
import { bindMailDownloads } from '../../../../shared/downloads/mailAttachments';
import { downloadOwner } from '../../../../shared/downloads/manager';
import { requireSecureMailServer } from '../../../../shared/mailbox/client';
import { authorizedFetch, getActiveSession, webMailboxScope } from '../api';
import type { AuthSession } from '../types';

export function useMailDownloads(session: AuthSession | null) {
  const identity = webMailboxScope(session);
  const owner = session ? downloadOwner(session) : '';
  useEffect(() => {
    if (!owner || !identity) return;
    const isCurrent = () => webMailboxScope(getActiveSession()) === identity;
    return bindMailDownloads({ owner, identity, isCurrent, transfer: async (path, signal, consume) => {
      let writing: Promise<void> | undefined;
      try {
        const options = { signal, redirect: 'error', cache: 'no-store', timeoutMs: 120_000 } as const;
        const response = await authorizedFetch(path, options, current => {
          if (!current || webMailboxScope(current) !== identity) throw new Error('client.mail.signIn');
          requireSecureMailServer(current.baseUrl);
        }, async (url, init) => {
          const result = await fetch(url, init);
          if (result.status === 200) {
            writing = consume(result, init.signal ?? undefined);
            await writing;
          } else {
            await result.body?.cancel();
          }
          return result;
        });
        if (response.status !== 200) throw new Error(response.status === 413
          ? 'client.mail.attachmentTooLarge' : 'client.mail.attachmentDownloadFailed');
      } finally {
        // Let the current storage checkpoint settle before the manager can retry this task.
        await writing?.catch(() => undefined);
      }
    } });
  }, [owner, identity]);
}
