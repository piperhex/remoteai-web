import { useState } from 'react';
import { Check, Folder } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import type { MailAccount } from './client';
import { AccountMark } from './MailAccountOptions';
import type { MailboxState } from './useMailbox';

export function MailFolderChoice({ account, folders, value, change }: {
  account: MailAccount; folders: MailboxState['folders']; value: string; change: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = t('client.mail.folders');
  const current = folders.find(item => item.id === value)?.label;
  const buttonLabel = [account.email, label, current].filter(Boolean).join(', ');
  return <>
    <button type="button" className="mail-icon mail-folder-choice" aria-label={buttonLabel} title={buttonLabel}
      aria-expanded={open} disabled={!folders.length} onClick={() => setOpen(true)}>
      <AccountMark account={account} />
    </button>
    {open && <AdaptiveSheet className="mail-choice-sheet" title={label} open onClose={() => setOpen(false)}>
      <div className="mail-options" role="radiogroup" aria-label={label}>
        {folders.map(item => <button type="button" key={item.id} role="radio" aria-label={item.accessibleLabel} aria-checked={item.id === value}
          onClick={() => { setOpen(false); if (item.id !== value) change(item.id); }}>
          <Folder size={19} aria-hidden="true" /><span>{item.label}</span>
          {item.id === value && <Check size={18} />}
          {item.count !== undefined && <small className="mail-folder-count">{item.count}</small>}</button>)}
      </div>
    </AdaptiveSheet>}
  </>;
}
