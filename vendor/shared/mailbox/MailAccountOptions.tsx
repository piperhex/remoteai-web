import { CircleCheck, CircleMinus, Inbox } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { providerLabels, type MailAccount } from './client';
import { MailAvatar } from './MailElements';
import { providerMarks } from './presentation';

export function AccountMark({ account }: { account?: MailAccount }) {
  if (account) return <MailAvatar {...providerMarks[account.provider]} square />;
  return <MailAvatar tone="mint" square>
    <span className="mail-stacked-inbox"><Inbox size={16} /><Inbox size={16} /></span>
  </MailAvatar>;
}

export function MailAccountOptions({ accounts, selected, choose, includeAll, disabled, label, remove }: {
  accounts: MailAccount[]; selected?: string; choose: (id?: string) => void;
  includeAll?: boolean; disabled?: boolean; label: string; remove?: () => void;
}) {
  const options: (MailAccount | undefined)[] = includeAll ? [undefined, ...accounts] : accounts;
  return <div className="mail-options" role="radiogroup" aria-label={label}>
    {options.map(account => {
      const checked = account?.id === selected;
      const name = account?.email ?? t('client.mail.allAccounts');
      const option = <button type="button" role="radio" key={account?.id ?? ''} aria-label={name}
        aria-checked={checked} disabled={disabled} onClick={() => choose(account?.id)}>
        <AccountMark account={account} />
        <span><strong>{name}</strong>
          {account && <small>{t(providerLabels[account.provider])}</small>}</span>
        {checked && <CircleCheck size={19} />}
      </button>;
      if (!account || !checked || !remove) return option;
      return <div key={account.id} className="mail-selected-account">
        {option}
        <button type="button" className="mail-remove-account" disabled={disabled} onClick={remove}
          title={t('client.mail.disconnect')} aria-label={t('client.mail.disconnect')}><CircleMinus size={17} /></button>
      </div>;
    })}
  </div>;
}
