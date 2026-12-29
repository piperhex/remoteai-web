import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Select } from 'antd';
import { Check, ChevronDown } from 'lucide-react';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { uiText } from '../../../../shared/localization/uiText';
import type { RemoteDevice } from '../types';
import './accountSheets.less';

function moveOption(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
  const index = rows.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1
    : (index + (event.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length;
  rows[next]?.focus();
}

export function AccountComputer({ device, online, disabled, choose }: {
  device: RemoteDevice; online: RemoteDevice[]; disabled: boolean; choose: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useId();
  const title = uiText('client.officialAccounts.selectDevice');
  const close = () => { setOpen(false); trigger.current?.focus(); };
  if (useDesktopLayout()) return <Select aria-label={title} className="accounts-device-selector"
    value={device.deviceId} disabled={disabled} onChange={choose}
    options={online.map(entry => ({ label: entry.name, value: entry.deviceId }))} />;
  return <>
    <button className="accounts-device-selector" type="button" role="combobox" aria-expanded={open} ref={trigger}
      aria-controls={open ? list : undefined} aria-label={title} aria-haspopup="listbox" disabled={disabled}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); }
      }}
      onClick={() => setOpen(true)}>
      <span>{device.name}</span><ChevronDown size={15} />
    </button>
    <AdaptiveSheet open={open} className="account-phone-sheet" title={title} onClose={close}
      onBack={close} presentation="bottom">
      <div id={list} role="listbox" aria-label={title} onKeyDown={event => {
        if (event.key === 'Escape') close();
        else moveOption(event);
      }}>
        {online.map(item => <button type="button" key={item.deviceId} role="option"
          disabled={disabled} aria-selected={item.deviceId === device.deviceId}
          autoFocus={item.deviceId === device.deviceId}
          onClick={() => { close(); choose(item.deviceId); }}>
          {item.name}{item.deviceId === device.deviceId && <Check size={18} />}
        </button>)}
      </div>
    </AdaptiveSheet>
  </>;
}
