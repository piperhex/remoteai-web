import { useState } from 'react';
import { Check, ChevronDown, Folder } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText as t } from '../localization/messages';
import type { MailFolder } from './client';

export function MailFolderChoice({ folders, value, change, disabled }: {
  folders: MailFolder[]; value: string; change: (id: string) => void; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = t('client.mail.folders');
  return <>
    <button type="button" className="mail-folder-choice" aria-label={label} aria-expanded={open}
      disabled={disabled || !folders.length} onClick={() => setOpen(true)}>
      <span>{folders.find(item => item.id === value)?.name ?? label}</span><ChevronDown size={18} /></button>
    {open && <AdaptiveSheet className="mail-choice-sheet" title={label} open onClose={() => setOpen(false)}>
      <div className="mail-options" role="radiogroup" aria-label={label}>
        {folders.map(item => <button type="button" key={item.id} role="radio" aria-checked={item.id === value}
          onClick={() => { setOpen(false); if (item.id !== value) change(item.id); }}>
          <Folder size={19} aria-hidden="true" /><span>{item.name}</span>
          {item.id === value && <Check size={18} />}</button>)}
      </div>
    </AdaptiveSheet>}
  </>;
}
