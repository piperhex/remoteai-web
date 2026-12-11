import { Monitor, Moon, Sun } from 'lucide-react';
import { t } from '../../localization/browserClient';
import type { ScreenPowerState } from '../screenControl';

export function ComputerScreenIcon({ state }: { state?: ScreenPowerState }) {
  const monitor = t('client.remoteDesktop.monitor');
  const status = state
    ? t(state === 'on' ? 'client.settings.on' : 'client.settings.off')
    : t('client.codexStatus.unknown');
  const label = [monitor, status].join(' · ');
  return <span className="rd-device-icon" title={label} role="img" aria-label={label} data-screen-state={state}>
    <Monitor size={23} strokeWidth={1.8} aria-hidden>
      {state === 'on' && <Sun x={6.5} y={4.5} width={11} height={11} strokeWidth={2.8} />}
      {state === 'off' && <Moon x={7} y={5} width={10} height={10} fill="currentColor" strokeWidth={1.8} />}
    </Monitor>
  </span>;
}
