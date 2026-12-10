import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, CircleAlert, Plus } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { useDesktopLayout } from '../layout/useDesktopLayout';
import { replySubject, type LocatedMailSummary, type MailAttachmentDownload, type MailboxClient } from './client';
import { ComposeMail, ConnectMail } from './MailForms';
import { AccountSwitch, MailAccounts } from './MailAccounts';
import { MailHeading, MailWelcome } from './MailElements';
import { MailInbox } from './MailInbox';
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
  notificationAction?: ReactNode;
  client: MailboxClient; openUrl: (url: string) => Promise<void>; onBack: () => void; cache?: MailboxCacheStorage;
  downloadAttachment?: MailAttachmentDownload;
  openMessageUrl?: (url: string) => Promise<void>;
  openConnectionUrl?: (url: string) => Promise<void>;
}

export function MailboxPage({ client, openUrl, openConnectionUrl, openMessageUrl, onBack, cache,
  downloadAttachment, notificationAction }: Props) {
  const mail = useMailbox(client, openConnectionUrl ?? openUrl, cache);
  const desktop = useDesktopLayout();
  const [panel, setPanel] = useState<Panel>('list');
  const [sent, setSent] = useState(false);
  const [isReply, setIsReply] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  useEffect(() => { if (panel === 'read' && !mail.message) setPanel('list'); }, [panel, mail.message]);
  const account = mail.accounts.find(item => item.id === mail.accountId);
  const inbox = panel === 'list' || panel === 'read';
  const hasReader = panel === 'read' && !!mail.message;
  const cachedListError = mail.showingCached && (mail.error === 'client.mail.unavailable' || mail.error === 'client.mail.failed');
  const manage = () => { mail.cancelOpen(); setSent(false); setAccountsOpen(true); };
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
  const read = async (item: LocatedMailSummary) => {
    if (await mail.openMessage(item)) { setSent(false); setPanel('read'); }
  };
  const hasInbox = Boolean(account || mail.allInboxes);
  const loading = inbox && ((mail.busy && !mail.loadingMore) || !!mail.openingKey)
    || panel === 'connect' && mail.changingAccount || panel === 'compose' && mail.sending;
  const actions = inbox && hasInbox && (desktop
    ? <button className="mail-secondary" type="button" onClick={add} disabled={mail.changingAccount}>
      <Plus size={16} />{t('client.mail.addAccount')}</button>
    : panel === 'list' && <AccountSwitch account={account} compact onClick={manage} />);
  const refreshLoading = loading && !desktop && panel === 'list' && hasInbox;
  return <section className="mailbox-page" aria-label={t('client.mail.title')}>
    {!(desktop && panel === 'compose') && <MailHeading title={t(panelTitles[panel])} back={back} busy={panel === 'connect' && mail.changingAccount}
      nested={panel !== 'list'} actions={panel === 'list' && hasInbox && notificationAction
        ? <>{notificationAction}{actions}</> : actions} />}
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
    {inbox && hasInbox && <MailInbox mail={mail} account={account} refreshLoading={refreshLoading}
      desktop={desktop} reading={panel === 'read'}
      manage={manage} compose={() => compose(false)} read={item => void read(item)} openUrl={openMessageUrl ?? openUrl}
      handleAuxClick={!!openMessageUrl}
      downloadAttachment={mail.features.attachments ? downloadAttachment : undefined} reply={() => compose(true)} exitReader={list} />}
    {panel === 'list' && !mail.accounts.length && !mail.busy && !mail.error && <MailWelcome action={add} />}
    {accountsOpen && <MailAccounts mail={mail} onClose={() => setAccountsOpen(false)} add={add} changed={list} />}
  </section>;
}
