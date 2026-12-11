import { Modal } from 'antd';
import { t } from '../../localization/browserClient';
import type { DeviceAction } from '../deviceActions';

export type ConfirmAction = Exclude<DeviceAction, 'screenOn'>;

const copy = {
  screenOff: ['client.deviceScreen.confirmTitle', 'client.deviceScreen.confirmMessage', 'client.deviceScreen.turnOff'],
  revoke: ['client.mobile.revokeUnattendedAccess.aee3c8',
    'client.mobile.afterRevokingEnableUnattendedAccessAgainOnTheComputerTo', 'client.mobile.revokeAccess'],
  remove: ['client.app.removeThisDevice', 'client.app.willReappearWhenItSignsInToTheDesktopApp',
    'client.app.removeDevice'],
} as const;

export function DeviceActionConfirmation({ action, name, allowed, onCancel, onConfirm }: {
  action: ConfirmAction; name: string; allowed: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const [title, content, confirm] = copy[action];
  return <Modal open width={400} title={t(title)} onCancel={onCancel} onOk={onConfirm}
    okText={t(confirm)} cancelText={t('client.accounts.cancel')}
    okButtonProps={{ disabled: !allowed, danger: action !== 'screenOff' }}>
    {action !== 'remove' && <strong className="rd-confirm-device">{name}</strong>}
    <p>{t(content, { value1: name })}</p>
  </Modal>;
}
