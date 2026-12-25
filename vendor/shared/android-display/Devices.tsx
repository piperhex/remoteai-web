import { useState } from 'react';
import { Button, Dropdown, Input, Modal, Segmented } from 'antd';
import { ChevronDown, MonitorSmartphone, Plus, RefreshCw, Unplug, Usb, Wifi } from 'lucide-react';
import { label, problem } from './model';
import type { AndroidDevice, DeviceAction } from './protocol';
import type { Workspace } from './useWorkspace';
import styles from './workspace.module.less';

function status(device: AndroidDevice) {
  if (device.status !== 'online') return label(device.status);
  return label(device.wifi ? 'wifi' : 'usb');
}

export function Devices({ workspace: ws, manage }: { workspace: Workspace; manage: () => void }) {
  const { device } = ws;
  const Icon = device?.wifi ? Wifi : Usb;
  const items = ws.devices.map(item => ({
    key: item.serial, label: <div className={styles.deviceItem}><strong>{item.name}</strong>
      <span>{item.serial} · {status(item)}</span></div>, onClick: () => ws.choose(item.serial),
  }));
  return <div className={styles.devices}>
    <Dropdown trigger={['click']} disabled={!items.length} overlayClassName={styles.menu}
      menu={{ items, selectable: true, selectedKeys: device ? [device.serial] : [] }}>
      <button type="button" className={styles.device} aria-label={label('chooseDevice')}
        title={device?.serial}>
        <Icon size="1.35em" />
        <span><strong>{device?.name || label('device')}</strong>
          <span data-online={device?.status === 'online'}>{device ? status(device) : label('noDevice')}</span>
        </span>
        <ChevronDown size="1em" />
      </button>
    </Dropdown>
    <button type="button" className={styles.action} onClick={manage} aria-label={label('manage')}
      title={label('addDevice')} disabled={!ws.client}><Plus /></button>
  </div>;
}

export function DeviceManager({ workspace: ws, close }: { workspace: Workspace; close: () => void }) {
  const [mode, setMode] = useState<'connect' | 'pair'>('connect');
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<ReturnType<typeof problem> | 'paired'>();
  const perform = async (action: DeviceAction) => {
    if (!ws.client || working) return;
    setWorking(true);
    setMessage(undefined);
    try {
      await ws.client.call(action);
      ws.refresh();
      if (action.action === 'pair') {
        setMessage('paired');
        setAddress('');
        setMode('connect');
      } else if (action.action === 'connect') {
        ws.choose(action.address);
        close();
      }
    } catch (error) { setMessage(problem(error)); }
    finally { setWorking(false); setCode(''); }
  };
  const submit = () => perform(mode === 'pair' ? { action: 'pair', address: address.trim(), code }
    : { action: 'connect', address: address.trim() });
  const canSubmit = !!address.trim() && (mode !== 'pair' || /^\d{6}$/.test(code));
  return <Modal open centered title={label('manage')} width={440} onCancel={close} footer={null}>
    <div className={styles.manage}>
      <header><MonitorSmartphone size="1.3em" /><strong>{label('device')}</strong>
        <Button type="text" icon={<RefreshCw size="1em" />} onClick={ws.refresh}
          aria-label={label('refresh')} title={label('refresh')} /></header>
      {ws.devices.map(device => <div key={device.serial} className={styles.connection}>
        <div><strong>{device.name}</strong><div>{device.serial} · {status(device)}</div></div>
        {device.wifi && <Button size="small" disabled={working} icon={<Unplug size="1em" />}
          onClick={() => perform({ action: 'disconnect', serial: device.serial })}>{label('disconnect')}</Button>}
      </div>)}
      <p>{label('usbGuide')}</p>
      <header><Wifi size="1.3em" /><strong>Wi-Fi</strong>
        <Segmented value={mode} onChange={value => {
          setMode(value === 'pair' ? 'pair' : 'connect'); setMessage(undefined); setCode(''); setAddress('');
        }} options={(['connect', 'pair'] as const).map(value => ({ value, label: label(value) }))} />
      </header>
      <p>{label(mode === 'pair' ? 'pairHint' : 'wifiGuide')}</p>
      <label>{label('address')}
        <Input value={address} autoComplete="off" placeholder="192.168.1.8:37541" maxLength={64}
          onChange={event => setAddress(event.target.value)} onPressEnter={() => { if (canSubmit) void submit(); }} />
      </label>
      {mode === 'pair' && <label>{label('pairCode')}
        <Input.Password inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6}
          onChange={event => setCode(event.target.value)} onPressEnter={() => { if (canSubmit) void submit(); }} />
      </label>}
      {message && <div role="status">{label(message)}</div>}
      <Button type="primary" block disabled={!canSubmit} loading={working} onClick={submit}
        aria-label={label(mode)} aria-busy={working}>{label(mode)}</Button>
    </div>
  </Modal>;
}
