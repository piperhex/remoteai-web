import { useState } from 'react';
import { ChevronDown, CircleMinus, CirclePlus } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import { type MailAccount, providerLabels } from './client';
import { AccountMark, MailAccountOptions } from './MailAccountOptions';
import type { MailboxState } from './useMailbox';

export function AccountSwitch({ account, onClick, compact, disabled }: {
  account?: MailAccount; onClick: () => void; compact?: boolean; disabled?: boolean;
}) {
  const className = ['mail-account-switch', compact && 'is-compact', !account && 'is-all'].filter(Boolean).join(' ');
  return <button type="button" className={className}
    disabled={disabled} aria-label={t('client.mail.accounts')} title={account?.email ?? t('client.mail.allAccounts')}
    onClick={onClick}>
    <AccountMark account={account} />
    {!compact && <span className="mail-account-text">
      <strong>{account ? t(providerLabels[account.provider]) : t('client.mail.allAccounts')}</strong>
      {account && <small>{account.email}</small>}</span>}
    <ChevronDown size={15} aria-hidden="true" />
  </button>;
}

export function MailAccounts({ mail, onClose, add, changed }: {
  mail: MailboxState; onClose: () => void; add: () => void; changed: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const close = () => { if (!mail.busy) onClose(); };
  const choose = (id?: string) => {
    onClose();
    if (id ? id === mail.accountId : mail.allInboxes) return;
    changed();
    if (id) void mail.selectAccount(id);
    else void mail.selectAllInboxes();
  };
  return <AdaptiveSheet title={t(confirm ? 'client.mail.disconnect' : 'client.mail.accounts')}
    className="mail-choice-sheet" open onClose={close} width={380}>
    {confirm ? <div className="mail-confirm-sheet" role="group" aria-label={t('client.mail.disconnect')}>
      <p>{t('client.mail.confirmDisconnect')}</p>
      <strong>{mail.accounts.find(account => account.id === mail.accountId)?.email}</strong>
      <div><button onClick={() => setConfirm(false)} disabled={mail.busy}>{t('client.mail.cancel')}</button>
        <button className="is-danger" disabled={mail.busy} onClick={() => {
          onClose(); changed(); void mail.disconnect();
        }}>{t('client.mail.disconnect')}</button></div>
    </div> : <div className="mail-sheet">
      <MailAccountOptions accounts={mail.accounts} includeAll={mail.accounts.length > 1}
        selected={mail.allInboxes ? undefined : mail.accountId} disabled={mail.busy}
        label={t('client.mail.accounts')} choose={choose} />
      <div className="mail-sheet-actions">
        <button onClick={() => { onClose(); add(); }} disabled={mail.busy}>
          <CirclePlus size={19} />{t('client.mail.addAccount')}</button>
        {!mail.allInboxes && <button className="is-danger" onClick={() => setConfirm(true)} disabled={mail.busy}>
          <CircleMinus size={19} />{t('client.mail.disconnect')}</button>}
      </div>
    </div>}
  </AdaptiveSheet>;
}
