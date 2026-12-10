import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { displayText as t } from '../localization/messages';
import type { MailMessage } from './client';
import { renderMailBody } from './messageBody';
import { fitMailTemplate } from './fitMailTemplate';

export function MailMessageBody({ message, openUrl, handleAuxClick }: {
  message: Pick<MailMessage, 'body' | 'html'>; openUrl: (url: string) => Promise<void>; handleAuxClick?: boolean;
}) {
  const html = useMemo(() => ({ __html: renderMailBody(message.body, message.html) }), [message.body, message.html]);
  const reader = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (reader.current) return fitMailTemplate(reader.current); }, [html]);
  const [failed, setFailed] = useState(false);
  const follow = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link) return;
    event.preventDefault();
    setFailed(false);
    void openUrl(link.href).catch(() => setFailed(true));
  };
  return <>
    <div ref={reader} className="mail-body mail-rich-content" onClick={follow}
      onAuxClick={handleAuxClick ? event => { if (event.button === 1) follow(event); } : undefined}
      dangerouslySetInnerHTML={html} />
    {failed && <p className="mail-note" role="alert">{t('client.officialAccounts.openBrowserFailed')}</p>}
  </>;
}
