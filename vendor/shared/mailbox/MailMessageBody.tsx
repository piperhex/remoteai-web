import { useMemo, useState } from 'react';
import { displayText as t } from '../localization/messages';
import type { MailMessage } from './client';
import { sanitizeMailHtml } from './richText';
import { displayPlainMailBody } from './plainText';

export function MailMessageBody({ message, openUrl }: {
  message: MailMessage; openUrl: (url: string) => Promise<void>;
}) {
  const html = useMemo(() => message.html && sanitizeMailHtml(message.html), [message.html]);
  const [failed, setFailed] = useState(false);
  if (!html) return <div className="mail-body">{displayPlainMailBody(message.body)}</div>;
  return <>
    <div className="mail-body mail-rich-content" onClick={event => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link) return;
      event.preventDefault();
      setFailed(false);
      void openUrl(link.href).catch(() => setFailed(true));
    }} dangerouslySetInnerHTML={{ __html: html }} />
    {failed && <p className="mail-note" role="alert">{t('client.officialAccounts.openBrowserFailed')}</p>}
  </>;
}
