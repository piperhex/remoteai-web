import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import { AccountMark, MailAccountOptions } from './MailAccountOptions';
import type { MailAccount } from './client';

export function MailFromAccount({ accounts, account, change, disabled }: {
  accounts: MailAccount[]; account: MailAccount; change?: (id: string) => void; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const label = t('client.mail.fromAccount');
  const identity = <><AccountMark account={account} /><strong id={id}>{account.email}</strong></>;
  if (!change) return <div className="mail-draft-account" title={label}>{identity}</div>;
  return <>
    <button type="button" className="mail-draft-account mail-from-choice" aria-labelledby={id + '-label ' + id}
      aria-expanded={open} disabled={disabled} onClick={() => setOpen(true)}>
      <span id={id + '-label'} hidden>{label}</span>{identity}<ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <AdaptiveSheet title={label} open onClose={() => setOpen(false)} width={380} className="mail-choice-sheet">
      <MailAccountOptions accounts={accounts} selected={account.id} disabled={disabled} label={label}
        choose={id => { if (id) change(id); setOpen(false); }} />
    </AdaptiveSheet>}
  </>;
}
