import { useMemo } from 'react';
import { indexPath, settingsPath, webhookClient } from '../../../../shared/webhooks/protocol';
import { authorizedFetch } from '../api';
import type { AuthSession } from '../types';

const owner = (session: AuthSession | null) =>
  session ? JSON.stringify([session.baseUrl, session.profile?.id || session.email]) : '';

export function useWebWebhookClient(session: AuthSession | null) {
  const scope = owner(session);
  const baseUrl = session?.baseUrl;
  const client = useMemo(() => {
    if (!baseUrl) return;
    return webhookClient(baseUrl, async request => {
      const response = await authorizedFetch(request ? settingsPath : indexPath, {
        method: request ? 'POST' : 'GET', body: request && JSON.stringify(request),
        cache: 'no-store', redirect: 'error', timeoutMs: 35_000,
      }, current => {
        if (owner(current) !== scope) throw new Error('account_changed');
      });
      const data: unknown = await response.json().catch(() => undefined);
      return { status: response.status, data };
    });
  }, [baseUrl, scope]);
  return { client, scope };
}
