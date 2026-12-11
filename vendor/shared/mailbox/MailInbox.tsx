import { CircleAlert, Inbox, LoaderCircle, PencilLine, RefreshCw, Reply } from 'lucide-react';
import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { displayText as t } from '../localization/messages';
import type { LocatedMailMessage, LocatedMailSummary, MailAccount, MailAttachmentDownload } from './client';
import { MailAttachments } from './MailAttachments';
import { mailSender } from './presentation';
import { AccountMark } from './MailAccountOptions';
import { MailAvatar, MailButton, mailDate, MailFolderIcon } from './MailElements';
import { MailMessageBody } from './MailMessageBody';
import { MailSearch } from './MailSearch';
import { useMailPagination } from './useMailPagination';
import type { MailboxState } from './useMailbox';

interface InboxProps {
  mail: MailboxState; accountSwitch: ReactNode; compose: () => void;
  read: (item: LocatedMailSummary) => void; reply: () => void; exitReader: () => void;
  desktop: boolean; reading: boolean; refreshLoading: boolean;
  readerBack?: ReactNode; notificationAction?: ReactNode;
  openUrl: (url: string) => Promise<void>;
  handleAuxClick?: boolean;
  downloadAttachment?: MailAttachmentDownload;
}

function MailRow({ item, source, selected, open, busy }: {
  item: LocatedMailSummary; source?: MailAccount; selected: boolean; busy: boolean;
  open: (row: HTMLButtonElement) => void;
}) {
  const sender = mailSender(item.from);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  return <button type="button" className={'mail-row' + (item.unread ? ' is-unread' : '')}
    aria-current={selected ? 'true' : undefined} disabled={busy}
    onMouseDown={event => { mouseStart.current = { x: event.clientX, y: event.clientY }; }}
    onClick={event => {
      const start = mouseStart.current;
      mouseStart.current = null;
      const dragged = start && (start.x !== event.clientX || start.y !== event.clientY);
      const selection = window.getSelection();
      if (event.detail && dragged && selection && !selection.isCollapsed
        && event.currentTarget.contains(selection.anchorNode)) return;
      open(event.currentTarget);
    }}>
    <MailAvatar {...sender} />
    <span className={'mail-summary' + (source ? ' has-source' : '')}>
      <span className="mail-summary-meta"><strong title={item.from}>{sender.name}</strong>
        <time dateTime={item.date} title={mailDate(item.date)}>{mailDate(item.date, true)}</time></span>
      <span className="mail-summary-subject">
        <span>{item.subject || t('client.mail.noSubject')}</span>
        {item.unread && <i className="mail-dot" role="img" aria-label={t('client.mail.unread')} />}
      </span>
      {source && <small className="mail-row-source" aria-label={t('client.mail.sourceAccount', { email: source.email })}
        title={t('client.mail.sourceAccount', { email: source.email })}>
        <Inbox size={12} aria-hidden="true" /><span>{source.email}</span></small>}
    </span>
  </button>;
}

function MessageReader({ message, source, reply, title, back, openUrl, handleAuxClick, downloadAttachment }: {
  message: LocatedMailMessage; source?: MailAccount; reply: () => void; title: Ref<HTMLHeadingElement>;
  back?: ReactNode;
  openUrl: (url: string) => Promise<void>; downloadAttachment?: MailAttachmentDownload;
  handleAuxClick?: boolean;
}) {
  const sender = mailSender(message.from);
  return <article className="mail-reader">
    <div className="mail-letter">
      <div className="mail-letter-heading">{back}
        <h2 ref={title} tabIndex={-1}>{message.subject || t('client.mail.noSubject')}</h2>
      </div>
      <div className="mail-from"><MailAvatar {...sender} /><div>
        <strong>{sender.name}</strong>
        {sender.address && sender.address !== sender.name && <small>{sender.address}</small>}
        {message.date && <time dateTime={message.date}>{mailDate(message.date)}</time>}
        {source && <small className="mail-received-by">
          {t('client.mail.sourceAccount', { email: source.email })}</small>}
      </div></div>
      <MailMessageBody message={message} openUrl={openUrl} handleAuxClick={handleAuxClick} key={message.id} />
      {message.truncated && <p className="mail-note">{t('client.mail.truncated')}</p>}
      <MailAttachments key={message.key} message={message} download={downloadAttachment} />
      <button type="button" className="mail-secondary mail-reply" onClick={reply}>
        <Reply size={16} />{t('client.mail.reply')}</button>
    </div>
  </article>;
}

function InboxStatus({ mail }: { mail: MailboxState }) {
  if (!mail.allInboxes || !mail.partialAccountIds.length || mail.error) return null;
  const unavailable = !mail.messages.length && mail.partialAccountIds.length === mail.accounts.length;
  return <div className={'mail-feedback mail-inbox-notice' + (unavailable ? '' : ' mail-partial')}
    role={unavailable ? 'alert' : 'status'}>
    <CircleAlert size={16} />{t(mail.showingCached ? 'client.mail.showingCached'
      : unavailable ? 'client.mail.unavailable' : 'client.mail.partialInbox')}
    <button type="button" onClick={() => void mail.retryInboxes()} disabled={mail.busy}>
      {t('client.mail.retryInboxes')}</button>
  </div>;
}

function FolderRail({ mail, accountSwitch, compose, exitReader }: Pick<InboxProps,
  'mail' | 'accountSwitch' | 'compose' | 'exitReader'>) {
  return <aside className="mail-rail">
    {accountSwitch}
    <button type="button" className="mail-primary mail-compose" onClick={compose}>
      <PencilLine size={17} />{t('client.mail.compose')}</button>
    <div className="mail-rail-label">{t(mail.allInboxes ? 'client.mail.accounts' : 'client.mail.folders')}</div>
    <nav className="mail-folders" aria-label={t(mail.allInboxes ? 'client.mail.accounts' : 'client.mail.folders')}>
      {mail.allInboxes ? mail.accounts.map(item => <button type="button" key={item.id}
        title={item.email} onClick={() => { exitReader(); void mail.selectAccount(item.id); }}>
        <AccountMark account={item} /><span className="mail-rail-address">{item.email}</span></button>)
        : mail.folders.map(folder => <button type="button" key={folder.id}
        aria-label={folder.accessibleLabel} aria-current={mail.folderId === folder.id ? 'true' : undefined}
        onClick={() => { exitReader(); void mail.selectFolder(folder.id); }}>
        <MailFolderIcon id={folder.id} /><span>{folder.label}</span>
        {folder.count !== undefined && <small className="mail-folder-count">{folder.count}</small>}</button>)}
    </nav>
  </aside>;
}

export function MailInbox(props: InboxProps) {
  const { mail, compose, read, reply, reading, desktop } = props;
  const list = useRef<HTMLDivElement>(null);
  const { end, onScroll } = useMailPagination(mail, list);
  const title = useRef<HTMLHeadingElement>(null);
  const origin = useRef<{ row: HTMLButtonElement; offset: number } | null>(null);
  const loading = useRef<HTMLDivElement>(null);
  const wasReading = useRef(false);
  useLayoutEffect(() => {
    if (reading) (title.current ?? loading.current)?.focus({ preventScroll: true });
    else if (wasReading.current && origin.current?.row.isConnected && list.current) {
      list.current.scrollTop = origin.current.offset;
      origin.current.row.focus({ preventScroll: true });
    }
    wasReading.current = reading;
  }, [reading, mail.message?.key]);
  const source = (id?: string) => mail.allInboxes ? mail.accounts.find(item => item.id === id) : undefined;
  const folder = mail.folders.find(item => item.id === mail.folderId)?.label ?? t('client.mail.folders');
  const refresh = <MailButton label={t('client.mail.refresh')} disabled={mail.busy}
    loading={props.refreshLoading} action={() => { props.exitReader(); void mail.refresh(); }}>
    <RefreshCw size={16} /></MailButton>;
  return <div className={'mail-workspace' + (reading ? ' is-reading' : '')}>
    {desktop && <FolderRail {...props} />}
    <div className="mail-inbox">
      {desktop && <div className="mail-folder-head"><div>
        <h1>{mail.allInboxes ? t('client.mail.allAccounts') : folder}</h1>
        {mail.allInboxes && <small>{t('client.mail.allInboxesHint')}</small>}
      </div><div className="mail-folder-actions">{!reading && props.notificationAction}{refresh}</div></div>}
      {(!desktop || mail.features.search || mail.total !== null) &&
        <MailSearch key={JSON.stringify([mail.accountId, mail.folderId])}
          mail={mail} exitReader={props.exitReader} refresh={!desktop && refresh} />}
      {!reading && <InboxStatus mail={mail} />}
      <div className="mail-list" ref={list} key={JSON.stringify([mail.accountId, mail.folderId, mail.query])}
        onScroll={onScroll} aria-busy={mail.busy && !mail.loadingMore}>
        {mail.messages.map(item => <MailRow key={item.key} item={item} source={source(item.accountId)}
          selected={reading && (mail.openingKey || mail.message?.key) === item.key}
          busy={!mail.canOpenMessage(item)} open={row => {
            origin.current = { row, offset: list.current?.scrollTop ?? 0 };
            read(item);
          }} />)}
        {!mail.messages.length && !mail.next && !mail.busy && !mail.error && !mail.partialAccountIds.length &&
          <div className="mail-empty-folder"><Inbox aria-hidden="true" />
            <p>{t(mail.query ? 'client.mail.noSearchResults'
              : mail.allInboxes ? 'client.mail.allInboxesEmpty' : 'client.mail.empty')}</p></div>}
        {(mail.next || mail.paginationLabel) && <div className="mail-list-footer">
          {mail.paginationLabel ? <div role="status" className="mail-page-status">
            {mail.busy && <LoaderCircle aria-hidden="true" />}
            {t(mail.paginationLabel)}
          </div> : <button type="button" ref={end} disabled={mail.busy} onClick={() => void mail.more()}
            className={'mail-more' + (desktop && !mail.error && typeof IntersectionObserver !== 'undefined'
              ? ' is-automatic' : '')}>
            {t('client.mail.more')}</button>}
        </div>}
      </div>
    </div>
    {reading && !mail.message && mail.openingKey && <div className="mail-reader mail-reader-loading"
      ref={loading} tabIndex={-1} role="status" aria-label={t('client.projectBrowser.loading')}>{props.readerBack}</div>}
    {reading && mail.message && <MessageReader message={mail.message} reply={reply} title={title} back={props.readerBack}
      openUrl={props.openUrl}
      handleAuxClick={props.handleAuxClick}
      downloadAttachment={props.downloadAttachment} source={source(mail.message.accountId)} />}
    {!desktop && !reading && <button type="button" className="mail-primary mail-compose-fab"
      onClick={compose}><PencilLine size={18} />{t('client.mail.compose')}</button>}
  </div>;
}
