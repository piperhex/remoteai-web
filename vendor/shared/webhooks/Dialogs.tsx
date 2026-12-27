import { useState, type CSSProperties } from 'react';
import { Button, Input, Modal } from 'antd';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { t } from '../localization/browserClient';
import { CopyValue, Problem } from './Common';
import { ForwardDialog } from './ForwardDialog';
import type { Manager } from './useWebhooks';
import styles from './webhooks.module.less';

interface Props {
  manager: Manager;
  device: string;
  palette: CSSProperties;
}

function CreateDialog({ manager, device, palette }: Props) {
  const [name, setName] = useState('');
  const valid = name.trim() && !/[\x00-\x1f\x7f]/.test(name);
  const { busy } = manager;
  const submit = () => { if (valid && !busy) void manager.issue({ name }); };
  return <Modal open centered width={440} title={t('client.webhooks.create')}
    onCancel={() => manager.open()} onOk={submit} okText={t('client.webhooks.create')}
    okButtonProps={{ disabled: !valid }} confirmLoading={busy} cancelText={t('client.webhooks.cancel')}
    cancelButtonProps={{ disabled: busy }} keyboard={!busy} closable={!busy} maskClosable={false}>
    <div style={palette} className={styles.dialog}>
      <div className={styles.meta}>{t('client.webhooks.device')}<strong>{device}</strong></div>
      <label className={styles.field}>{t('client.webhooks.name')}
        <Input autoFocus maxLength={80} value={name} placeholder={t('client.webhooks.nameHint')} disabled={busy}
          onChange={event => setName(event.target.value)} onPressEnter={event => {
            if (!event.nativeEvent.isComposing) submit();
          }} />
      </label>
      <div className={styles.warning}><ShieldAlert size="1.25em" />{t('client.webhooks.permission')}</div>
      <Problem issue={manager.error} />
    </div>
  </Modal>;
}

export function Dialogs(props: Props) {
  const { manager, palette } = props;
  const { dialog, busy } = manager;
  if (!dialog) return null;
  const close = () => manager.open();
  if (dialog.kind === 'create') return <CreateDialog {...props} />;
  if (dialog.kind === 'forward') return <ForwardDialog {...props} entry={dialog.entry} append={dialog.append} />;
  if (dialog.kind === 'issued') return <Modal open centered width={440} keyboard={false}
    title={t(dialog.rotated ? 'client.webhooks.rotated' : 'client.webhooks.created')}
    closable={false} maskClosable={false} footer={<Button type="primary" onClick={close}>
      {t('client.webhooks.saved')}</Button>}>
    <div style={palette} className={styles.dialog}>
      <div className={styles.warning}><KeyRound size="1.2em" />{t('client.webhooks.saveKey')}</div>
      <CopyValue label={t('client.webhooks.address')} action={t('client.webhooks.copyAddress')}
        value={manager.client.address(dialog.credentials.id)} />
      <CopyValue label={t('client.webhooks.key')} action={t('client.webhooks.copyKey')} value={dialog.credentials.key} />
    </div>
  </Modal>;
  const confirm = () => {
    if (dialog.kind === 'remove') return manager.edit('remove', dialog.entry.id);
    if (dialog.kind === 'rotate') return manager.issue({ id: dialog.hook.id });
    return manager.edit('delete', dialog.hook.id);
  };
  const title = t(dialog.kind === 'rotate' ? 'client.webhooks.rotate' : 'client.webhooks.delete');
  const prompt = {
    remove: 'client.webhooks.removeConfirm', delete: 'client.webhooks.deleteConfirm',
    rotate: 'client.webhooks.rotateConfirm',
  } as const;
  return <Modal open centered width={400} title={title} okText={title} onOk={confirm}
    onCancel={close} okButtonProps={{ danger: true }} cancelButtonProps={{ disabled: busy, autoFocus: true }}
    cancelText={t('client.webhooks.cancel')} confirmLoading={busy} keyboard={!busy} maskClosable={!busy} closable={false}>
    <div style={palette} className={styles.dialog}>
      <strong>{dialog.kind === 'remove' ? dialog.entry.title || dialog.entry.source : dialog.hook.name}</strong>
      {t(prompt[dialog.kind])}
      <Problem issue={manager.error} />
    </div>
  </Modal>;
}
