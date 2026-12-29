import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { INBOX_CHANGED } from '../../../../shared/webhooks/pending';
import { useWebhookNotice, type WebhookEvent } from '../../../../shared/webhooks/useWebhookNotice';

function subscribe(listener: (event: WebhookEvent) => void) {
  const receive = (event: Event) => {
    if (event instanceof CustomEvent && event.detail === 'webhook-message') listener(event.detail);
  };
  window.addEventListener(INBOX_CHANGED, receive);
  return () => window.removeEventListener(INBOX_CHANGED, receive);
}

export function WebhookNotice({ open }: { open: () => void }) {
  const visible = useWebhookNotice(subscribe);
  useLanguage();
  if (!visible) return null;
  return <button type="button" className="webhook-notice" aria-live="polite"
    aria-label={t('client.webhooks.openInbox')} onClick={open}>
    <span>{t('client.webhooks.received')}</span>
    <strong>{t('client.webhooks.openInbox')}</strong>
  </button>;
}
