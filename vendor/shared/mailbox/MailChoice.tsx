import { useState } from 'react';
import { ChevronDown, Circle, CircleDot } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { useDesktopLayout } from '../layout/useDesktopLayout';

export function MailChoice<T extends string>({ label, options, value, disabled, change }: {
  label: string; options: { id: T; name: string }[]; value: string; disabled: boolean; change: (value: T) => void;
}) {
  const desktop = useDesktopLayout();
  const [open, setOpen] = useState(false);
  if (desktop) return <select aria-label={label} disabled={disabled} value={value}
    onChange={event => change(event.target.value as T)}>
    {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
  </select>;
  return <>
    <button type="button" className="mail-choice" aria-label={label} aria-expanded={open}
      disabled={disabled || !options.length} onClick={() => setOpen(true)}>
      <span>{options.find(item => item.id === value)?.name ?? label}</span><ChevronDown size={16} /></button>
    {open && <AdaptiveSheet title={label} open onClose={() => setOpen(false)}>
      <div className="mail-options" role="radiogroup" aria-label={label}>
        {options.map(item => <button type="button" key={item.id} role="radio" aria-checked={item.id === value}
          onClick={() => { setOpen(false); change(item.id); }}>
          {item.id === value ? <CircleDot size={18} /> : <Circle size={18} />}{item.name}</button>)}
      </div>
    </AdaptiveSheet>}
  </>;
}
