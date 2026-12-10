import { Search, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { displayText as t } from '../localization/messages';
import type { MailboxState } from './useMailbox';

export function MailSearch({ mail, exitReader, refresh }: {
  mail: MailboxState; exitReader: () => void; refresh: ReactNode;
}) {
  const [draft, setDraft] = useState(mail.query);
  useEffect(() => { setDraft(mail.query); }, [mail.query]);
  const submit = (value: string) => {
    exitReader();
    void mail.search(value);
  };
  return <div className="mail-search-row">
    {mail.features.search && <form className="mail-search" role="search" onSubmit={event => {
      event.preventDefault();
      submit(draft);
    }}>
      <button type="submit" disabled={!mail.folderId} aria-label={t('client.mail.search')} title={t('client.mail.search')}>
        <Search size={16} /></button>
      <input type="search" enterKeyHint="search" value={draft} disabled={!mail.folderId}
        aria-label={t('client.mail.search')} placeholder={t('client.mail.search')}
        onChange={event => setDraft(Array.from(event.target.value).slice(0, 256).join(''))} />
      {(mail.query || draft) && <button type="button" aria-label={t('client.mail.clearSearch')}
        title={t('client.mail.clearSearch')} onClick={() => { setDraft(''); if (mail.query) submit(''); }}>
        <X size={15} /></button>}
    </form>}
    {mail.total !== null && <small className="mail-total">{t('client.mail.messageCount', { count: mail.total })}</small>}
    {refresh}
  </div>;
}
