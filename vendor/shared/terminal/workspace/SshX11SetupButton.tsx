import { useState } from 'react';
import { Button, Popover } from 'antd';
import { Check, PackageOpen } from 'lucide-react';
import { remoteErrorText } from '../../localization/errors';
import { displayText as t } from '../../localization/messages';
import { sshError } from '../ssh';
import type { SshHost } from './useSshHosts';

const labels = {
  idle: 'client.ssh.installX11',
  preparing: 'client.ssh.x11Starting',
  ready: 'client.ssh.x11Ready',
} as const;

export function SshX11SetupButton({ host }: { host?: SshHost }) {
  const [state, setState] = useState<keyof typeof labels>('idle');
  const [error, setError] = useState('');
  const preparing = state === 'preparing';

  async function prepare() {
    if (!host || preparing) return;
    setError('');
    setState('preparing');
    try {
      if (!host.api.ssh?.ensureX11) throw new Error('client.ssh.updateRequired');
      await host.api.ssh.ensureX11({});
      setState('ready');
    } catch (cause) {
      setError(sshError(cause, 'client.ssh.x11Unavailable'));
      setState('idle');
    }
  }

  return <Popover placement="bottomRight" trigger="click" open={!!error}
    onOpenChange={open => { if (!open) setError(''); }}
    styles={{ root: { maxWidth: 'min(400px, calc(100vw - 24px))' } }}
    content={<span role="alert">{remoteErrorText(error)}</span>}>
    <Button title={host?.name} disabled={!host} aria-disabled={!host || preparing} loading={preparing}
      onClick={() => void prepare()}
      icon={state === 'ready' ? <Check size={15} /> : <PackageOpen size={15} />}>
      <span aria-live="polite">{t(labels[state])}</span>
    </Button>
  </Popover>;
}
