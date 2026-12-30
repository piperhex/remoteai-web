import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Popover } from 'antd';
import { ChevronDown, CirclePlus, MailCheck, Settings } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import { type MailAccount, providerLabels } from './client';
import { AccountMark, MailAccountOptions } from './MailAccountOptions';
import { MailRefreshSettings } from './MailRefreshSettings';
import type { MailboxState } from './useMailbox';

interface Props {
  mail: MailboxState; account?: MailAccount; compact: boolean;
  onOpen: () => void; add: () => void; changed: () => void;
}

// Align the menu with the header inset, before the 44px back button and its 4px gap.
const mobileMenuAlign = { offset: [-48, 8] };

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const index = options.indexOf(event.target as HTMLButtonElement);
  if (!options.length) return;
  event.preventDefault();
  options[(index + step + options.length) % options.length].focus();
}

export function MailAccounts({ mail, account, compact, onOpen, add, changed }: Props) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [settings, setSettings] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const label = t('client.mail.accounts');
  const title = account?.email ?? t('client.mail.allAccounts');
  const toggle = (next: boolean) => { if (next) onOpen(); setOpen(next); };
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };
  const choose = (accountId?: string) => {
    close();
    if (accountId ? accountId === mail.accountId : mail.allInboxes) return;
    changed();
    if (accountId) void mail.selectAccount(accountId);
    else void mail.selectAllInboxes();
  };
  const content = <div className="mail-account-menu" id={id} ref={menu} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
    else moveFocus(event);
  }}>
    <MailAccountOptions accounts={mail.accounts} includeAll={mail.accounts.length > 1} label={label}
      selected={account?.id} choose={choose} disabled={mail.changingAccount}
      remove={() => { close(); setConfirm(true); }} />
    {account && mail.features.markAllRead && mail.folderId.toUpperCase() === 'INBOX' &&
      <button type="button" className="mail-add-account" disabled={mail.changingAccount}
        onClick={() => { close(); void mail.markAllRead(); }}>
        <MailCheck size={19} />{t('client.mail.markAllRead')}</button>}
    <button type="button" className="mail-add-account" disabled={mail.changingAccount}
      onClick={() => { close(); add(); }}><CirclePlus size={19} />{t('client.mail.addAccount')}</button>
    <button type="button" className="mail-add-account" onClick={() => { close(); setSettings(true); }}>
      <Settings size={19} />{t('client.app.settings')}</button>
  </div>;
  const className = ['mail-account-switch', compact && 'is-compact', !account && 'is-all'].filter(Boolean).join(' ');
  return <>
    <Popover open={open} onOpenChange={toggle} trigger="click" placement="bottomLeft"
      align={compact ? mobileMenuAlign : undefined}
      arrow={false} destroyOnHidden classNames={{ root: 'mail-account-popup' }} content={content}
      getPopupContainer={element => element.closest<HTMLElement>('.mailbox-page') ?? document.body}
      afterOpenChange={visible => {
        if (visible && document.activeElement === trigger.current) {
          menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
        }
      }}>
      <button ref={trigger} type="button" className={className} aria-label={compact ? [title, label].join(', ') : label}
        title={title} aria-expanded={open} aria-controls={open ? id : undefined}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') { event.preventDefault(); toggle(true); }
          if (event.key === 'Escape' && open) { event.stopPropagation(); close(); }
        }}>
        {compact ? <span dir={account ? 'ltr' : undefined}>{title}</span> : <>
          <AccountMark account={account} />
          <span className="mail-account-text">
            <strong>{account ? t(providerLabels[account.provider]) : title}</strong>
            {account && <small>{account.email}</small>}
          </span>
        </>}
        <ChevronDown size={compact ? 16 : 15} aria-hidden="true" />
      </button>
    </Popover>
    {settings && <MailRefreshSettings interval={mail.interval} close={() => setSettings(false)} />}
    {confirm && account && <AdaptiveSheet title={t('client.mail.disconnect')} className="mail-choice-sheet"
      open onClose={() => setConfirm(false)} width={380}>
      <div className="mail-confirm-sheet">
        <p>{t('client.mail.confirmDisconnect')}</p><strong>{account.email}</strong>
        <div><button onClick={() => setConfirm(false)}>{t('client.mail.cancel')}</button>
          <button className="is-danger" disabled={mail.changingAccount} onClick={() => {
            setConfirm(false); changed(); void mail.disconnect();
          }}>{t('client.mail.disconnect')}</button></div>
      </div>
    </AdaptiveSheet>}
  </>;
}
