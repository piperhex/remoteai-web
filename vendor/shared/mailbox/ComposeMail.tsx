import { useState, type FormEvent } from 'react';
import { ChevronLeft, Eye, Send } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { useDesktopLayout } from '../layout/useDesktopLayout';
import { AddMailFiles, DraftFileList } from './MailAttachments';
import { MailDraftPreview } from './MailDraftPreview';
import { MailFromAccount } from './MailFromAccount';
import { MailRichEditor } from './MailRichEditor';
import { sanitizeMailHtml } from './richText';
import { useMailDraftFiles } from './useMailDraftFiles';
import type { MailboxState } from './useMailbox';

interface ComposeProps {
  mail: MailboxState;
  recipient: string;
  initialSubject: string;
  initialBody?: string;
  inReplyTo?: string;
  replyAccountId?: string;
  onSent: () => void;
  onBack?: () => void;
  openUrl: (url: string) => Promise<void>;
  handleAuxClick?: boolean;
}

export function ComposeMail({ mail, recipient, initialSubject, initialBody = '', inReplyTo, replyAccountId,
  onSent, onBack, openUrl, handleAuxClick }: ComposeProps) {
  const desktop = useDesktopLayout();
  const [to, setTo] = useState(recipient);
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [html, setHtml] = useState('');
  const [preview, setPreview] = useState(false);
  const [from, setFrom] = useState(replyAccountId || mail.accountId || mail.accounts[0]?.id);
  const account = mail.accounts.find(item => item.id === from);
  const changeFrom = mail.allInboxes && !replyAccountId && mail.accounts.length > 1 ? setFrom : undefined;
  const files = useMailDraftFiles();
  const busy = files.preparing;
  const fileNotice = files.notice && <p className="mail-file-error" role="alert">{files.notice}</p>;
  const formatted = () => mail.features.richText && html && body.trim() ? sanitizeMailHtml(html) : undefined;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!account || busy || mail.sending) return;
    const markup = formatted();
    await files.submit(attachments =>
      mail.sendFrom(account.id, { to, subject, body, html: markup, inReplyTo, attachments }), onSent);
  };
  const sender = account && <MailFromAccount accounts={mail.accounts} account={account} change={changeFrom} disabled={busy} />;
  const attach = mail.features.attachments &&
    <AddMailFiles input={files.input} add={files.add} choose={files.choose} disabled={busy} />;
  const ready = account && to.trim() && (body.trim() || files.files.length);
  const send = <button className="mail-primary" type="submit" disabled={busy || mail.sending || !ready}>
    <Send size={16} />{t('client.mail.send')}</button>;
  return <div className={'mail-editor-scroll' + (desktop ? ' mail-compose-desktop' : '')}>
    <form className="mail-form mail-draft" onSubmit={submit} aria-label={t('client.mail.compose')}>
      <fieldset>
        {desktop ? <header className="mail-compose-actions">
          {send}
          <button className="mail-secondary" type="button" onClick={() => setPreview(true)}>
            <Eye size={16} />{t('client.chat.preview')}</button>
          {attach}
          {onBack && <button className="mail-icon mail-compose-back" type="button" onClick={onBack}
            aria-label={t('client.mail.back')} title={t('client.mail.back')}><ChevronLeft size={16} /></button>}
        </header> : sender}
        <div className="mail-compose-fields">
          <label className="mail-line-field"><span>{t('client.mail.to')}</span>
            <input value={to} disabled={busy} required inputMode="email" autoFocus={desktop && !recipient}
              onChange={event => setTo(event.target.value)} /></label>
          <label className="mail-line-field mail-subject-field"><span>{t('client.mail.subject')}</span>
            <input value={subject} disabled={busy} aria-label={t('client.mail.subject')} placeholder={desktop ? undefined : t('client.mail.subject')}
              onChange={event => setSubject(event.target.value)} /></label>
        </div>
        {desktop && <><DraftFileList files={files.files} remove={busy ? undefined : files.remove} />{fileNotice}</>}
        {mail.features.richText ? <MailRichEditor initialBody={initialBody} disabled={busy} desktop={desktop}
          autoFocus={desktop && !!recipient} change={(text, markup) => { setBody(text); setHtml(markup); }} />
          : <textarea disabled={busy} aria-label={t('client.mail.body')} placeholder={t('client.mail.body')} value={body}
            required={!files.files.length} autoFocus={desktop && !!recipient} onChange={event => setBody(event.target.value)} />}
        {!desktop && <><DraftFileList files={files.files} remove={busy ? undefined : files.remove} />{fileNotice}</>}
        {desktop ? <footer className="mail-compose-sender">
          <span>{t('client.mail.fromAccount')}</span>{sender}
        </footer> : <footer>{attach}{send}</footer>}
      </fieldset>
    </form>
    {desktop && preview && <MailDraftPreview subject={subject} from={account?.email} to={to} body={body} html={formatted()}
      files={files.files} openUrl={openUrl} handleAuxClick={handleAuxClick} close={() => setPreview(false)} />}
  </div>;
}
