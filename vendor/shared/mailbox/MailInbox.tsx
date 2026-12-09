import { Inbox, PencilLine, RefreshCw, Reply } from 'lucide-react';
import { useLayoutEffect, useRef, type Ref } from 'react';
import { displayText as t } from '../localization/messages';
import type { MailAccount, MailMessage, MailSummary } from './client';
import { mailSender } from './presentation';
import { AccountSwitch } from './MailAccounts';
import { MailAvatar, MailButton, mailDate, MailFolderIcon } from './MailElements';
import { MailFolderChoice } from './MailChoice';
import type { MailboxState } from './useMailbox';

interface InboxProps {
  mail: MailboxState; account: MailAccount; manage: () => void; compose: () => void;
  read: (id: string) => void; reply: () => void; exitReader: () => void; desktop: boolean; reading: boolean;
}

function MailRow({ item, selected, open, busy }: {
  item: MailSummary; selected: boolean; open: (row: HTMLButtonElement) => void; busy: boolean;
}) {
  const sender = mailSender(item.from);
  return <button type="button" className={'mail-row' + (item.unread ? ' is-unread' : '')}
    aria-current={selected ? 'true' : undefined} disabled={busy} onClick={event => open(event.currentTarget)}>
    <MailAvatar {...sender} />
    <span className="mail-summary">
      <span className="mail-summary-meta"><strong title={item.from}>{sender.name}</strong>
        <time dateTime={item.date} title={mailDate(item.date)}>{mailDate(item.date, true)}</time></span>
      <span className="mail-summary-subject">
        <span>{item.subject || t('client.mail.noSubject')}</span>
        {item.unread && <i className="mail-dot" role="img" aria-label={t('client.mail.unread')} />}
      </span>
    </span>
  </button>;
}

function MessageReader({ message, reply, title }: {
  message: MailMessage; reply: () => void; title: Ref<HTMLHeadingElement>;
}) {
  const sender = mailSender(message.from);
  return <article className="mail-reader">
    <div className="mail-letter">
      <h2 ref={title} tabIndex={-1}>{message.subject || t('client.mail.noSubject')}</h2>
      <div className="mail-from"><MailAvatar {...sender} /><div>
        <strong>{sender.name}</strong>
        {sender.address && sender.address !== sender.name && <small>{sender.address}</small>}
        {message.date && <time dateTime={message.date}>{mailDate(message.date)}</time>}
      </div></div>
      <div className="mail-body">{message.body}</div>
      {message.truncated && <p className="mail-note">{t('client.mail.truncated')}</p>}
      <button type="button" className="mail-secondary mail-reply" onClick={reply}>
        <Reply size={16} />{t('client.mail.reply')}</button>
    </div>
  </article>;
}

function FolderRail({ mail, account, compose, manage, exitReader }: Pick<InboxProps,
  'mail' | 'account' | 'compose' | 'manage' | 'exitReader'>) {
  return <aside className="mail-rail">
    <AccountSwitch account={account} onClick={manage} disabled={mail.busy} />
    <button type="button" className="mail-primary mail-compose" onClick={compose} disabled={mail.busy}>
      <PencilLine size={17} />{t('client.mail.compose')}</button>
    <div className="mail-rail-label">{t('client.mail.folders')}</div>
    <nav className="mail-folders" aria-label={t('client.mail.folders')}>
      {mail.folders.map(folder => <button type="button" key={folder.id} disabled={mail.busy}
        aria-current={mail.folderId === folder.id ? 'true' : undefined}
        onClick={() => { exitReader(); void mail.selectFolder(folder.id); }}>
        <MailFolderIcon id={folder.id} /><span>{folder.name}</span></button>)}
    </nav>
  </aside>;
}

export function MailInbox(props: InboxProps) {
  const { mail, account, compose, read, reply, reading, desktop } = props;
  const list = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const origin = useRef<{ row: HTMLButtonElement; offset: number } | null>(null);
  const wasReading = useRef(false);
  useLayoutEffect(() => {
    if (reading) title.current?.focus({ preventScroll: true });
    else if (wasReading.current && origin.current?.row.isConnected && list.current) {
      list.current.scrollTop = origin.current.offset;
      origin.current.row.focus({ preventScroll: true });
    }
    wasReading.current = reading;
  }, [reading, mail.message?.id]);
  const folder = mail.folders.find(item => item.id === mail.folderId)?.name ?? t('client.mail.folders');
  return <div className={'mail-workspace' + (reading ? ' is-reading' : '')}>
    {desktop && <FolderRail {...props} />}
    <div className="mail-inbox">
      <div className="mail-folder-head"><div>
        {desktop ? <h2>{folder}</h2> : <MailFolderChoice folders={mail.folders} value={mail.folderId}
          disabled={mail.busy} change={id => { props.exitReader(); void mail.selectFolder(id); }} />}
        {!desktop && <small>{account.email}</small>}
      </div><MailButton label={t('client.mail.refresh')} disabled={mail.busy} action={() => {
        props.exitReader(); void mail.refresh();
      }}><RefreshCw size={16} /></MailButton></div>
      <div className="mail-list" ref={list} key={account.id + '/' + mail.folderId} aria-busy={mail.busy}>
        {mail.messages.map(item => <MailRow key={item.id} item={item} selected={reading && mail.message?.id === item.id}
          busy={mail.busy} open={row => {
            origin.current = { row, offset: list.current?.scrollTop ?? 0 };
            read(item.id);
          }} />)}
        {!mail.messages.length && !mail.busy && !mail.error && <div className="mail-empty-folder">
          <Inbox aria-hidden="true" /><p>{t('client.mail.empty')}</p></div>}
        {mail.next && <button type="button" className="mail-more" disabled={mail.busy} onClick={() => void mail.more()}>
          {t('client.mail.more')}</button>}
      </div>
    </div>
    {reading && mail.message && <MessageReader message={mail.message} reply={reply} title={title} />}
    {!desktop && !reading && <button type="button" className="mail-primary mail-compose-fab"
      onClick={compose} disabled={mail.busy}><PencilLine size={18} />{t('client.mail.compose')}</button>}
  </div>;
}
