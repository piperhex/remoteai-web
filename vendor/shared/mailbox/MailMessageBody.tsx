import { useMemo, useState, type MouseEvent } from 'react';
import { displayText as t } from '../localization/messages';
import type { MailMessage } from './client';
import { renderMailBody } from './messageBody';

export function MailMessageBody({ message, openUrl, handleAuxClick }: {
  message: MailMessage; openUrl: (url: string) => Promise<void>; handleAuxClick?: boolean;
}) {
  const html = useMemo(() => renderMailBody(message.body, message.html), [message.body, message.html]);
  const [failed, setFailed] = useState(false);
  const follow = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link) return;
    event.preventDefault();
    setFailed(false);
    void openUrl(link.href).catch(() => setFailed(true));
  };
  return <>
    <div className="mail-body mail-rich-content" onClick={follow}
      onAuxClick={handleAuxClick ? event => { if (event.button === 1) follow(event); } : undefined}
      dangerouslySetInnerHTML={{ __html: html }} />
    {failed && <p className="mail-note" role="alert">{t('client.officialAccounts.openBrowserFailed')}</p>}
  </>;
}
