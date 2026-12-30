import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronLeft, CircleAlert } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { useDesktopLayout } from '../layout/useDesktopLayout';
import { replySubject, type LocatedMailSummary, type MailAttachmentDownload, type MailboxClient } from './client';
import type { MailboxSession } from './useMailboxSession';
import { ComposeMail, ConnectMail } from './MailForms';
import { MailAccounts } from './MailAccounts';
import { MailFolderChoice } from './MailChoice';
import { MailButton, MailHeading, MailWelcome } from './MailElements';
import { MailInbox } from './MailInbox';
import { MailListSkeleton } from './MailList';
import { useMailbox } from './useMailbox';
import type { MailboxCacheStorage } from './cache';
import './mailbox.less';

const panelTitles = {
  list: 'client.mail.title',
  read: 'client.mail.title',
  compose: 'client.mail.compose',
  connect: 'client.mail.addAccount',
} as const;
type Panel = keyof typeof panelTitles;
interface Props {
  notificationAction?: ReactNode; active?: boolean;
  client: MailboxClient | MailboxSession; cache?: MailboxCacheStorage;
  openUrl: (url: string) => Promise<void>; onBack: () => void;
  downloadAttachment?: MailAttachmentDownload;
  openMessageUrl?: (url: string) => Promise<void>;
  openConnectionUrl?: (url: string) => Promise<void>;
}

export function MailboxPage({ client, openUrl, openConnectionUrl, openMessageUrl, onBack, cache,
  downloadAttachment, notificationAction, active = true }: Props) {
  const mail = useMailbox(client, openConnectionUrl ?? openUrl, cache, active);
  const desktop = useDesktopLayout();
  const [panel, setPanel] = useState<Panel>('list');
  const [sent, setSent] = useState(false);
  const [isReply, setIsReply] = useState(false);
  const readerActive = Boolean(mail.openingKey || mail.message);
  useEffect(() => { if (panel === 'read' && !readerActive) setPanel('list'); }, [panel, readerActive]);
  const account = mail.accounts.find(item => item.id === mail.accountId);
  const inbox = panel === 'list' || panel === 'read';
  const hasReader = panel === 'read' && readerActive;
  const cachedListError = mail.showingCached && (mail.error === 'client.mail.unavailable' || mail.error === 'client.mail.failed');
  const manage = () => { mail.cancelOpen(); setSent(false); };
  const add = () => { mail.cancelOpen(); mail.clearError(); setSent(false); setPanel('connect'); };
  const compose = (reply: boolean) => { mail.cancelOpen(); mail.clearError(); setSent(false); setIsReply(reply); setPanel('compose'); };
  const list = () => { mail.closeMessage(); setSent(false); setPanel('list'); };
  const back = () => {
    if (panel === 'list') { onBack(); return; }
    if (panel !== 'read' || !mail.showingCached) mail.clearError();
    mail.cancelOAuth();
    if (panel === 'compose' && isReply && mail.message) { setPanel('read'); return; }
    list();
  };
  const read = (item: LocatedMailSummary) => {
    void mail.openMessage(item);
    setSent(false);
    setPanel('read');
  };
  const hasInbox = Boolean(account || mail.allInboxes);
  const placeholder = panel === 'list' && (!mail.catalogLoaded || mail.busy) && !mail.loadingMore && !mail.error &&
    !mail.messages.length && <MailListSkeleton directory={desktop && !hasInbox} />;
  const loading = inbox && (mail.busy && !mail.loadingMore)
    || panel === 'connect' && mail.changingAccount || panel === 'compose' && mail.sending;
  const accountSwitch = <MailAccounts mail={mail} account={account} compact={!desktop}
    onOpen={manage} add={add} changed={list} />;
  const mobileInbox = !desktop && panel === 'list' && hasInbox;
  const heading = mobileInbox ? accountSwitch : t(panelTitles[panel]);
  const actions = mobileInbox && <>
    {notificationAction}
    {account && !mail.allInboxes &&
      <MailFolderChoice account={account} folders={mail.folders} value={mail.folderId}
        change={id => { list(); void mail.selectFolder(id); }} />}
  </>;
  const refreshLoading = loading && mobileInbox;
  const readerBack = desktop && hasReader &&
    <MailButton label={t('client.mail.back')} action={back}><ChevronLeft size={18} /></MailButton>;
  return <section className="mailbox-page" aria-label={t('client.mail.title')}>
    {((!desktop && panel !== 'compose') || panel === 'connect') && <MailHeading title={heading} back={back}
      busy={panel === 'connect' && mail.changingAccount} nested={panel !== 'list'} actions={actions} />}
    {loading && !hasReader && !refreshLoading &&
      <progress className="mail-progress" aria-label={t('client.projectBrowser.loading')} />}
    {mail.error && !(hasReader && cachedListError) && <div className="mail-feedback" role="alert"><CircleAlert size={16} />
      {t(cachedListError && inbox ? 'client.mail.showingCached' : mail.error)}
      {panel === 'list' && <button onClick={() => void mail.refresh()} disabled={mail.busy}>
        {t('client.mail.refresh')}</button>}
    </div>}
    {sent && panel === 'list' && <div className="mail-feedback is-success" role="status">
      <CheckCircle2 size={16} />{t('client.mail.sent')}</div>}
    {panel === 'connect' && <ConnectMail mail={mail} onDone={() => setPanel('list')} />}
    {panel === 'compose' && <ComposeMail mail={mail} onBack={back} openUrl={openMessageUrl ?? openUrl}
      handleAuxClick={!!openMessageUrl}
      replyAccountId={isReply ? mail.message?.accountId : undefined}
      recipient={isReply ? mail.message?.replyTo || mail.message?.from || '' : ''}
      inReplyTo={isReply ? mail.message?.internetMessageId : undefined}
      initialSubject={isReply ? replySubject(mail.message?.subject ?? '') : ''} onSent={() => {
        mail.closeMessage(); setSent(true); setPanel('list'); void mail.refreshMessages();
      }} />}
    {!hasInbox && placeholder}
    {inbox && hasInbox && <MailInbox mail={mail} refreshLoading={refreshLoading} placeholder={placeholder}
      desktop={desktop} reading={panel === 'read'} readerBack={readerBack} notificationAction={notificationAction}
      accountSwitch={accountSwitch} compose={() => compose(false)} read={read} openUrl={openMessageUrl ?? openUrl}
      handleAuxClick={!!openMessageUrl}
      downloadAttachment={mail.features.attachments ? downloadAttachment : undefined} reply={() => compose(true)} exitReader={list} />}
    {panel === 'list' && mail.catalogLoaded && !mail.accounts.length && !mail.busy && !mail.error &&
      <MailWelcome action={add} />}
  </section>;
}
