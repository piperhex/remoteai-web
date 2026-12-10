import { useState } from 'react';
import { Check, ChevronDown, Folder } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import type { MailboxState } from './useMailbox';

export function MailFolderChoice({ email, folders, value, change }: {
  email: string; folders: MailboxState['folders']; value: string; change: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = t('client.mail.folders');
  const current = folders.find(item => item.id === value)?.label;
  const buttonLabel = [email, label, current].filter(Boolean).join(', ');
  return <>
    <button type="button" className="mail-folder-choice" aria-label={buttonLabel} title={buttonLabel}
      aria-expanded={open} disabled={!folders.length} onClick={() => setOpen(true)}>
      <span dir="ltr">{email}</span><ChevronDown size={16} aria-hidden="true" />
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
