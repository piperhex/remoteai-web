import { Button, Dropdown, Menu, Modal, Space, Tooltip } from 'antd';
import { useLayoutEffect, useRef } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { uiText } from '../localization/uiText';
import { AntigravityAccountModal } from './AntigravityAccountModal';
import { antigravityMenu, type AntigravityManagement } from './useAntigravityAccounts';
import { antigravityExternalAction, type AntigravityAccount } from './antigravityAccounts';

type ActionProps = {
  manager: AntigravityManagement;
  account: Pick<AntigravityAccount, 'id' | 'active' | 'proxyRunning'>;
  labels?: { activate: string; deactivate: string };
};

function externalAction({ manager, account, labels }: ActionProps) {
  const action = antigravityExternalAction(account);
  if (!action) return undefined;
  return {
    ...action, active: Boolean(account.active),
    label: labels?.[action.kind] ?? action.label,
    run: () => void manager.perform(action.kind, account.id),
  };
}

export function AntigravityExternalButton(props: ActionProps) {
  const wrapper = useRef<HTMLSpanElement>(null);
  const action = externalAction(props);
  const busy = props.manager.busy;
  useLayoutEffect(() => {
    if (!busy && wrapper.current && document.activeElement === wrapper.current) {
      wrapper.current.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [busy]);
  if (!action) return null;
  return <Tooltip title={action.hint} trigger={['hover', 'focus', 'click']} styles={{ root: { maxWidth: 400 } }}>
    <span ref={wrapper} tabIndex={action.disabled ? 0 : -1}><Button size="small"
      type={action.active ? 'default' : 'primary'} danger={action.active}
      disabled={busy || !props.manager.ready || action.disabled}
      onClick={event => {
        // Disabling the clicked button would drop keyboard events outside the dialog during the switch.
        if (document.activeElement === event.currentTarget) wrapper.current?.focus({ preventScroll: true });
        action.run();
      }}>{action.label}</Button></span>
  </Tooltip>;
}

export function AntigravityAccountActions(props: ActionProps & { label: string; onChoose?: () => void }) {
  const { manager, account, label, onChoose } = props;
  const action = externalAction(props);
  const menu = { items: [
    ...(onChoose && action ? [{ key: 'external', label: action.hint ?? action.label, disabled: action.disabled,
      onClick: () => { onChoose(); action.run(); } }] : []),
    ...antigravityMenu(manager, account, onChoose),
  ] };
  const disabled = manager.busy || !manager.ready;
  if (onChoose) return <Menu {...menu} disabled={disabled} selectable={false} />;
  return <Space size={4}>
    {action && <AntigravityExternalButton {...props} />}
    <Dropdown trigger={['click']} menu={menu} placement="bottomRight" disabled={disabled}>
      <Button size="small" disabled={disabled} aria-label={label} icon={<MoreHorizontal size={16} />} />
    </Dropdown>
  </Space>;
}

export function AntigravityAccountDialogs({ manager }: { manager: AntigravityManagement }) {
  const { dialog, setDialog, ready } = manager;
  if (!ready || !dialog) return null;
  const close = () => setDialog(undefined);
  if (dialog.kind === 'login') return <AntigravityAccountModal transport={manager.transport} accountId={dialog.id}
    onClose={close} onSaved={() => { close(); manager.reload(); }} />;
  return <Modal open width={400} title={uiText('client.officialAccounts.remove')}
    okText={uiText('client.officialAccounts.remove')} cancelText={uiText('client.officialAccounts.cancel')}
    okButtonProps={{ danger: true, disabled: manager.accounts.some(item => item.id === dialog.id && item.active) }}
    onCancel={close}
    onOk={() => { close(); void manager.perform('delete', dialog.id); }}>
    {uiText('client.antigravity.removeHint')}
  </Modal>;
}
