import { useEffect, useId, useRef, useState } from 'react';
import { Button, Switch, theme } from 'antd';
import { uiText } from '../localization/uiText';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import type { GuiSettingsClient, ProxyScope, ProxyToggleApi } from '../remote-chat/guiSettings';
import styles from './ProxyTransportSettings.module.less';

type Props = { api: Pick<GuiSettingsClient, 'webSockets' | 'imageReuse'>; scope?: ProxyScope };
type SwitchProps = { api: ProxyToggleApi; scope: ProxyScope; label: string; hint?: string; describedBy?: string };

export function ProxyTransportSettings({ api, scope }: Props) {
  useGuiLanguage();
  const { token } = theme.useToken();
  const description = useId();
  const card = { color: token.colorText, background: token.colorBgContainer,
    borderColor: token.colorBorderSecondary, borderRadius: token.borderRadiusLG };
  return <div className={styles.groups}>
    <div className={styles.settings} style={card}>
      <p style={{ color: token.colorTextSecondary }}>{uiText('client.proxyWebSocket.description')}</p>
      {scope !== 'local' && <TransportSwitch api={api.webSockets} scope="agentHub"
        label={uiText('client.proxyWebSocket.agentHub')} hint={uiText('client.proxyWebSocket.nextMessage')} />}
      {scope !== 'agentHub' && <TransportSwitch api={api.webSockets} scope="local"
        label={uiText('client.proxyWebSocket.local')} hint={uiText('client.proxyWebSocket.restart')} />}
    </div>
    <div className={styles.settings} style={card}>
      <p id={description} style={{ color: token.colorTextSecondary }}>{uiText('client.proxyImageReuse.description')}</p>
      {scope !== 'local' && <TransportSwitch api={api.imageReuse} scope="agentHub"
        label={uiText('client.proxyImageReuse.agentHub')} describedBy={description} />}
      {scope !== 'agentHub' && <TransportSwitch api={api.imageReuse} scope="local"
        label={uiText('client.proxyImageReuse.local')} describedBy={description} />}
    </div>
  </div>;
}

function TransportSwitch({ api, scope, label, hint, describedBy }: SwitchProps) {
  const { token } = theme.useToken();
  const description = useId();
  const [enabled, setEnabled] = useState<boolean>();
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  useEffect(() => {
    const current = ++revision.current;
    setEnabled(undefined);
    setFailed(false);
    setPending(true);
    void api.read(scope).then(value => {
      if (current !== revision.current) return;
      if (typeof value === 'boolean') setEnabled(value);
      else setFailed(true);
    }).catch(() => {
      if (current === revision.current) setFailed(true);
    }).finally(() => {
      if (current === revision.current) setPending(false);
    });
    return () => { revision.current++; };
  }, [api, scope, attempt]);

  async function save(next: boolean) {
    if (pending || enabled === undefined) return;
    const current = ++revision.current;
    setPending(true);
    setFailed(false);
    try {
      const saved = await api.write(scope, next);
      if (current !== revision.current) return;
      if (saved === next) setEnabled(saved);
      else setFailed(true);
    } catch {
      if (current === revision.current) setFailed(true);
    } finally {
      if (current === revision.current) setPending(false);
    }
  }

  return <section className={styles.row} style={{ borderColor: token.colorBorderSecondary }}>
    <div>
      <h3>{label}</h3>
      {hint && <p id={description} style={{ color: token.colorTextSecondary }}>{hint}</p>}
      {failed && <div role="alert" className={styles.error} style={{ color: token.colorError }}>
        {enabled === undefined ? <>
          {uiText('client.workspaceActions.couldNotLoadSettingsPleaseTryAgain')}
          <Button size="small" onClick={() => setAttempt(value => value + 1)}>{uiText('client.terminal.retry')}</Button>
        </> : uiText('client.configEditor.couldNotSavePleaseTryAgain')}
      </div>}
    </div>
    <Switch size="small" checked={enabled ?? false} loading={pending} disabled={pending || enabled === undefined}
      aria-label={label} aria-describedby={describedBy ?? description} onChange={next => void save(next)} />
  </section>;
}
