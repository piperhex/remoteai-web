import { useEffect } from 'react';
import { Button, notification } from 'antd';
import { Webhook } from 'lucide-react';
import { t } from '../localization/browserClient';
import { INBOX_CHANGED } from './pending';

const key = 'webhook-inbox';

export function notifyWebhook(type: 'webhook-message' | 'webhook-changed') {
  window.dispatchEvent(new CustomEvent(INBOX_CHANGED, { detail: type }));
}

/** Silence edits and refreshes. Only go to the inbox after an explicit click. */
export function WebhookAlerts({ active, openInbox }: { active: boolean; openInbox: () => void }) {
  const [api, holder] = notification.useNotification({ maxCount: 1 });
  useEffect(() => {
    if (active) {
      api.destroy(key);
      return;
    }
    const received = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail !== 'webhook-message') return;
      api.open({ key, icon: <Webhook size="1em" />, message: t('client.webhooks.received'),
        placement: 'bottomRight', style: { maxWidth: 400 }, pauseOnHover: true,
        actions: <Button type="primary" onClick={() => { api.destroy(key); openInbox(); }}>
          {t('client.webhooks.openInbox')}
        </Button> });
    };
    window.addEventListener(INBOX_CHANGED, received);
    return () => window.removeEventListener(INBOX_CHANGED, received);
  }, [active, api, openInbox]);
  return holder;
}
