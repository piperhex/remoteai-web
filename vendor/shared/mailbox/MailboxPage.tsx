import { useState, type ReactNode } from 'react';
import { ChevronLeft, Inbox, Mail, Pencil, Plus, RefreshCw, Reply, Unplug } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { getInterfaceLanguage } from '../localization/interfaceLanguage';
import { replySubject, type MailboxClient } from './client';
import { ComposeMail, ConnectMail } from './MailForms';
import { useMailbox, type MailboxState } from './useMailbox';
import { MailChoice } from './MailChoice';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { useDesktopLayout } from '../layout/useDesktopLayout';
import './mailbox.less';

type Panel = 'list' | 'connect' | 'compose' | 'read';
interface Props { client: MailboxClient; openUrl: (url: string) => Promise<void>; onBack: () => void }

function MailButton({ label, children, action, disabled }: {
  label: string; children: ReactNode; action: () => void; disabled?: boolean;
}) {
  return <button className="mail-icon" type="button" title={label} aria-label={label} onClick={action}
    disabled={disabled}>{children}</button>;
}
function EmptyMail({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mail-empty"><span className="mail-emblem"><Inbox aria-hidden="true" /></span>
    <h2>{title}</h2>{children}</div>;
}
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(getInterfaceLanguage(), {
    year: 'numeric', month: 'short', day: 'numeric',
  }) : '';
}
function InboxList({ mail, compose, read }: { mail: MailboxState; compose: () => void; read: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const desktop = useDesktopLayout();
  const removal = <><p>{t('client.mail.confirmDisconnect')}</p><button disabled={mail.busy} onClick={() => setConfirm(false)}>
    {t('client.mail.cancel')}</button><button disabled={mail.busy}
    onClick={() => { setConfirm(false); void mail.disconnect(); }}>{t('client.mail.disconnect')}</button></>;
  return <>
    <div className="mail-bar">
      <MailChoice label={t('client.mail.accounts')} value={mail.accountId} disabled={mail.busy}
        options={mail.accounts.map(({ id, email }) => ({ id, name: email }))}
        change={id => { setConfirm(false); void mail.selectAccount(id); }} />
      <MailButton label={t('client.mail.disconnect')} disabled={mail.busy} action={() => setConfirm(!confirm)}>
        <Unplug size={18} /></MailButton>
      {confirm && (desktop ? <div className="mail-confirm" role="group" aria-label={t('client.mail.disconnect')}>
        {removal}</div> : <AdaptiveSheet title={t('client.mail.disconnect')} open onClose={() => setConfirm(false)}>
          <div className="mail-confirm-sheet" role="group" aria-label={t('client.mail.disconnect')}>{removal}</div>
        </AdaptiveSheet>)}
    </div>
    <div className="mail-bar">
      <MailChoice label={t('client.mail.folders')} disabled={mail.busy} value={mail.folderId}
        options={mail.folders} change={id => void mail.selectFolder(id)} />
      <MailButton label={t('client.mail.refresh')} disabled={mail.busy} action={() => void mail.refresh()}>
        <RefreshCw size={17} /></MailButton>
      <button type="button" className="mail-primary mail-compose" onClick={compose} disabled={mail.busy}>
        <Pencil size={16} />{t('client.mail.compose')}</button>
    </div>
    <div className="mail-list" aria-busy={mail.busy}>
      {mail.messages.map(item => <button key={item.id} className={'mail-row' + (item.unread ? ' is-unread' : '')}
        disabled={mail.busy} onClick={() => read(item.id)}>
        <span className="mail-dot" aria-label={item.unread ? t('client.mail.unread') : undefined} />
        <span className="mail-summary"><strong>{item.from}</strong><span>{item.subject || t('client.mail.noSubject')}</span></span>
        <time dateTime={item.date}>{dateLabel(item.date)}</time>
      </button>)}
      {!mail.messages.length && !mail.busy && !mail.error && <EmptyMail title={t('client.mail.empty')} />}
      {mail.next && <button className="mail-more" disabled={mail.busy} onClick={() => void mail.more()}>
        {t('client.mail.more')}</button>}
    </div>
  </>;
}
export function MailboxPage({ client, openUrl, onBack }: Props) {
  const mail = useMailbox(client, openUrl);
  const [panel, setPanel] = useState<Panel>('list');
  const [sent, setSent] = useState(false);
  const [isReply, setIsReply] = useState(false);
  const add = () => { mail.clearError(); setSent(false); setPanel('connect'); };
  const compose = (reply: boolean) => { mail.clearError(); setSent(false); setIsReply(reply); setPanel('compose'); };
  const back = () => {
    if (panel === 'list') { onBack(); return; }
    mail.clearError(); mail.cancelOAuth();
    if (panel === 'compose' && isReply && mail.message) { setPanel('read'); return; }
    mail.closeMessage(); setPanel('list');
  };
  const subheading = panel === 'compose' ? 'client.mail.compose' : panel === 'connect' ? 'client.mail.addAccount' : null;
  const openMessage = async (id: string) => { if (await mail.openMessage(id)) { setSent(false); setPanel('read'); } };
  return <section className="mailbox-page" aria-label={t('client.mail.title')}>
    <header className="mail-heading">
      <MailButton label={t(panel === 'list' ? 'client.discovery.back' : 'client.mail.back')} action={back}
        disabled={mail.busy && panel !== 'list'}><ChevronLeft /></MailButton>
      <h1>{subheading ? t(subheading) : t('client.mail.title')}</h1>
      {panel === 'list' && !!mail.accounts.length && <MailButton label={t('client.mail.addAccount')}
        action={add} disabled={mail.busy}><Plus /></MailButton>}
    </header>
    {mail.busy && <progress className="mail-progress" aria-label={t('client.mail.title')} />}
    {mail.error && <div className="mail-feedback" role="alert">{t(mail.error)}
      {panel === 'list' && <button onClick={() => void mail.refresh()} disabled={mail.busy}>{t('client.mail.refresh')}</button>}</div>}
    {sent && panel === 'list' && <p className="mail-feedback" role="status">{t('client.mail.sent')}</p>}
    {panel === 'connect' && <ConnectMail mail={mail} openUrl={openUrl} onDone={() => setPanel('list')} />}
    {panel === 'compose' && <ComposeMail mail={mail} recipient={isReply ? mail.message?.replyTo || mail.message?.from || '' : ''}
      inReplyTo={isReply ? mail.message?.internetMessageId : undefined}
      initialSubject={isReply ? replySubject(mail.message?.subject ?? '') : ''} onSent={() => {
        mail.closeMessage(); setSent(true); setPanel('list'); void mail.refresh();
      }} />}
    {panel === 'read' && mail.message && <article className="mail-reader">
      <h2>{mail.message.subject || t('client.mail.noSubject')}</h2><div className="mail-from"><strong>{mail.message.from}</strong>
        <time dateTime={mail.message.date}>{dateLabel(mail.message.date)}</time></div>
      <div className="mail-body">{mail.message.body}</div>
      {mail.message.truncated && <p>{t('client.mail.truncated')}</p>}
      <button className="mail-primary" onClick={() => compose(true)}><Reply size={16} />{t('client.mail.reply')}</button>
    </article>}
    {panel === 'list' && (mail.accounts.length
      ? <InboxList mail={mail} compose={() => compose(false)} read={id => void openMessage(id)} />
      : !mail.busy && !mail.error && <EmptyMail title={t('client.mail.emptyTitle')}><p>{t('client.mail.emptyHint')}</p>
        <button className="mail-primary" onClick={add}><Mail size={16} />{t('client.mail.addAccount')}</button></EmptyMail>)}
  </section>;
}
