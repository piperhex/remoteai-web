import { useEffect, useRef, useState } from 'react';
import { ChevronRight, LockKeyhole, Monitor, Sun, Trash2 } from 'lucide-react';
import { ThreadContextMenu } from '../../chat/ThreadContextMenu';
import { t } from '../../localization/browserClient';
import { ComputerIdentity } from '../../remote-chat/ComputerIdentity';
import type { ChatComputer } from '../../remote-chat/devices';
import type { DesktopDeviceActions, DeviceAction } from '../deviceActions';
import { screenPowerError, supportsScreenControl } from '../screenControl';
import { useScreenPowerStatus } from '../useScreenPowerStatus';
import { ComputerScreenIcon } from './ComputerScreenIcon';
import { DeviceActionConfirmation, type ConfirmAction } from './DeviceActionConfirmation';
import './directoryComputerMenu.less';

const success = {
  screenOff: 'client.deviceScreen.offSent', screenOn: 'client.deviceScreen.onSent',
  revoke: 'client.mobile.unattendedAccessRevoked', remove: 'client.app.deviceRemoved',
} as const;
const fail = {
  revoke: 'client.mobile.couldNotRevokeAccessCheckYourConnectionAndTryAgain',
  remove: 'client.projectBrowser.unableToCompleteTheActionPleaseTryAgain',
} as const;

interface Props {
  device: ChatComputer;
  active: boolean;
  actions: DesktopDeviceActions;
  open: (computer: ChatComputer) => void;
  refresh: () => void;
  notify: (text: string, failed?: boolean) => void;
}

function useComputerAction({ device, active, actions, refresh, notify }: Props) {
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  const windows = supportsScreenControl(device);
  const screen = useScreenPowerStatus(device, active, actions.read);
  const allowed = (action: DeviceAction) => {
    if (action === 'remove') return !device.online;
    if (action === 'revoke') return windows;
    return windows && (action === 'screenOn' ? screen.action === 'on' : screen.action === 'off');
  };
  const run = async (action: DeviceAction) => {
    if (!active || pending.current || !allowed(action)) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      await actions.run(device.deviceId, action, controller.signal);
      if (controller.signal.aborted) return;
      notify(t(success[action]));
      if (action === 'remove') refresh();
    } catch (error) {
      if (!controller.signal.aborted) notify(t(action === 'revoke' || action === 'remove'
        ? fail[action] : screenPowerError(error)), true);
    } finally {
      pending.current = undefined;
      if (!controller.signal.aborted) {
        setBusy(false);
        if (action === 'screenOn' || action === 'screenOff') screen.refreshStatus();
      }
    }
  };
  return { busy, windows, screen, allowed, run };
}

export function DirectoryComputerCard(props: Props) {
  const { device, active, open } = props;
  const { busy, windows, screen, allowed, run } = useComputerAction(props);
  const [confirmation, confirm] = useState<ConfirmAction>();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { if (!active) { confirm(undefined); setMenuOpen(false); } }, [active]);
  const items = [
    ...(windows ? [{ key: 'screen', label: <span>{t(screen.label)}
      {screen.detail && <small className="rd-action-detail">{t(screen.detail)}</small>}</span>,
      icon: screen.action === 'on' ? <Sun size={16} /> : <Monitor size={16} />, disabled: !screen.action || busy,
      onClick: () => screen.action === 'on' ? void run('screenOn') : confirm('screenOff') },
    { type: 'divider' as const },
    { key: 'revoke', label: t('client.mobile.revokeUnattendedAccess'), icon: <LockKeyhole size={16} />,
      danger: true, disabled: busy, onClick: () => confirm('revoke') }] : []),
    { key: 'remove', label: t(device.online ? 'client.app.cannotRemoveWhileOnline' : 'client.app.removeDevice'),
      icon: <Trash2 size={16} />, danger: true, disabled: device.online || busy, onClick: () => confirm('remove') },
  ];
  return <>
    <ThreadContextMenu menu={{ items }} open={active && menuOpen} onOpenChange={setMenuOpen}
      overlayClassName="rd-device-menu">
      <button type="button" className="rd-device-card" data-online={device.online} aria-busy={busy}
        aria-haspopup="menu" aria-expanded={menuOpen} onClick={event => {
          if (device.online) open(device);
          else if (!event.detail) setMenuOpen(true);
        }}>
        <ComputerScreenIcon state={screen.state} />
        <span className="rd-device-label">
          <ComputerIdentity name={<strong>{device.name}</strong>} device={device} />
        </span>
        <span className="rd-device-presence">{t(device.online ? 'client.chat.online' : 'client.chat.offline')}</span>
        {device.online && <ChevronRight className="rd-device-open" size={16} aria-hidden />}
      </button>
    </ThreadContextMenu>
    {active && confirmation && <DeviceActionConfirmation action={confirmation} name={device.name}
      allowed={allowed(confirmation) && !busy} onCancel={() => confirm(undefined)} onConfirm={() => {
        if (allowed(confirmation)) { confirm(undefined); void run(confirmation); }
      }} />}
  </>;
}
