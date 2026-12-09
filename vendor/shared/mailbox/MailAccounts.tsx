import { useState } from 'react';
import { ChevronDown, CircleCheck, CircleMinus, CirclePlus } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import { type MailAccount, providerLabels } from './client';
import { providerMarks } from './presentation';
import { MailAvatar } from './MailElements';
import type { MailboxState } from './useMailbox';

export function AccountSwitch({ account, onClick, compact, disabled }: {
  account: MailAccount; onClick: () => void; compact?: boolean; disabled?: boolean;
}) {
  return <button type="button" className={'mail-account-switch' + (compact ? ' is-compact' : '')}
    disabled={disabled} aria-label={t('client.mail.accounts')} title={account.email} onClick={onClick}>
    <MailAvatar {...providerMarks[account.provider]} square />
    {!compact && <span className="mail-account-text"><strong>{t(providerLabels[account.provider])}</strong>
      <small>{account.email}</small></span>}
    <ChevronDown size={15} aria-hidden="true" />
  </button>;
}

export function MailAccounts({ mail, onClose, add, changed }: {
  mail: MailboxState; onClose: () => void; add: () => void; changed: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const close = () => { if (!mail.busy) onClose(); };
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
      <div className="mail-options" role="radiogroup" aria-label={t('client.mail.accounts')}>
        {mail.accounts.map(account => <button type="button" role="radio" key={account.id} aria-label={account.email}
          aria-checked={mail.accountId === account.id} disabled={mail.busy}
          onClick={() => {
            onClose();
            if (account.id === mail.accountId) return;
            changed();
            void mail.selectAccount(account.id);
          }}>
          <MailAvatar {...providerMarks[account.provider]} square />
          <span><strong>{account.email}</strong><small>{t(providerLabels[account.provider])}</small></span>
          {account.id === mail.accountId && <CircleCheck size={19} />}
        </button>)}
      </div>
      <div className="mail-sheet-actions">
        <button onClick={() => { onClose(); add(); }} disabled={mail.busy}>
          <CirclePlus size={19} />{t('client.mail.addAccount')}</button>
        <button className="is-danger" onClick={() => setConfirm(true)} disabled={mail.busy}>
          <CircleMinus size={19} />{t('client.mail.disconnect')}</button>
      </div>
    </div>}
  </AdaptiveSheet>;
}
