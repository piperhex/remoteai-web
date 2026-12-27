import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Popover, type InputRef } from 'antd';
import { Check, ChevronDown, Laptop, Monitor } from 'lucide-react';
import { t } from '../localization/browserClient';
import { ComputerIdentity } from '../remote-chat/ComputerIdentity';
import { ComputerSearchBar, type ComputerListRefresh } from '../remote-chat/ComputerSearchBar';
import { computerDetails, onlineComputersFirst, type ChatComputer, type ComputerSystem } from '../remote-chat/devices';
import { useDeviceMenu, type DeviceMenu } from '../remote-chat/useDeviceMenu';
import { useChatSurfaceTheme } from '../remote-chat/views/useChatSurfaceTheme';
import styles from './HostPicker.module.less';
import workspace from './workspace.module.less';

export interface HostPickerProps {
  hostId?: string;
  hostName?: string;
  computers: ChatComputer[];
  chooseComputer: (id: string) => void;
  chooseLocal?: () => void;
  localSystem?: ComputerSystem;
  refreshHosts?: ComputerListRefresh;
}

function HostOption({ device, localSystem, selected, choose }: {
  device?: ChatComputer; localSystem?: ComputerSystem; selected: boolean; choose: () => void;
}) {
  const Icon = selected ? Check : device ? Monitor : Laptop;
  const name = device?.name ?? t('client.composer.thisComputer');
  const status = device && t(device.online ? 'client.chat.online' : 'client.chat.offline');
  const system = device ?? localSystem;
  const heading = <span className={styles.heading}>
    <span>{name}</span>{status && <small>{status}</small>}
  </span>;
  return <button type="button" role="menuitemradio" aria-checked={selected} disabled={device && !device.online}
    aria-label={status ? `${name} ${status}` : name} aria-description={computerDetails(system)}
    className={styles.option} onClick={choose}>
    <Icon size="1.3em" aria-hidden="true" />
    <ComputerIdentity name={heading} device={system} />
  </button>;
}

function HostOptions({ hostId, computers, chooseComputer, chooseLocal, localSystem, refreshHosts, menu, close }:
  HostPickerProps & { menu: DeviceMenu; close: () => void }) {
  const matches = onlineComputersFirst(computers.filter(menu.matches));
  const showLocal = chooseLocal && [t('client.composer.thisComputer'), computerDetails(localSystem)]
    .some(value => value.toLocaleLowerCase().includes(menu.keyword));
  return <>
    {refreshHosts?.error && <p role="alert">{refreshHosts.error}</p>}
    {showLocal && <HostOption localSystem={localSystem} selected={!hostId}
      choose={() => { close(); chooseLocal(); }} />}
    {matches.map(device => <HostOption key={device.deviceId} device={device} selected={device.deviceId === hostId}
      choose={() => { close(); chooseComputer(device.deviceId); }} />)}
    {!showLocal && !matches.length && !refreshHosts?.error && <p role="status">
      {t(menu.keyword ? 'client.workspaceSettings.noMatchingComputers'
        : 'client.chat.openRemoteAiOnYourComputerAndSignInWith')}
    </p>}
  </>;
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  const panel = event.currentTarget;
  const options = Array.from(panel.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:enabled'));
  const current = options.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'ArrowDown' ? current + 1 : current < 0 ? options.length - 1 : current - 1;
  (options[next] ?? panel.querySelector('input'))?.focus();
}

export function HostPicker(props: HostPickerProps) {
  const { hostName, refreshHosts } = props;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<InputRef>(null);
  const id = useId();
  const menu = useDeviceMenu();
  const surface = useChatSurfaceTheme();
  const label = t('client.settings.chooseAComputer');
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const panel = <div className={styles.panel} style={surface} onBlur={event => {
    const next = event.relatedTarget;
    if (next && next !== trigger.current && !event.currentTarget.contains(next)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key !== 'Escape') return moveFocus(event);
    event.preventDefault();
    event.stopPropagation();
    close();
  }}>
    <ComputerSearchBar inputRef={search} query={menu.query} onQueryChange={menu.setQuery} refresh={refreshHosts}
      searchLabel={t('client.workspaceSettings.searchComputers')}
      refreshLabel={t('client.workspaceSettings.refreshComputerList')} />
    <div key={menu.keyword} className={styles.list} role="menu" id={id} aria-label={label}
      aria-busy={refreshHosts?.loading}>
      <HostOptions {...props} menu={menu} close={close} />
    </div>
  </div>;
  return <Popover trigger="click" placement="bottomRight" arrow={false} open={open} content={panel}
    destroyOnHidden styles={{ body: { padding: 0, overflow: 'hidden' } }}
    onOpenChange={next => { if (next) menu.reset(); setOpen(next); }}
    afterOpenChange={next => { if (next) search.current?.focus(); }}>
    <button type="button" ref={trigger} className={workspace.host} aria-label={label} title={hostName}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}>
      <Monitor size="1em" /><span>{hostName || label}</span><ChevronDown size="1em" />
    </button>
  </Popover>;
}
