import { useEffect, useId, useRef, useState } from 'react';
import { Button, Switch, theme } from 'antd';
import { uiText } from '../localization/uiText';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import type { ProxyScope, ProxyWebSocketApi } from '../remote-chat/guiSettings';
import styles from './ProxyWebSocketSettings.module.less';

type Props = { api: ProxyWebSocketApi; scope?: ProxyScope };

export function ProxyWebSocketSettings({ api, scope }: Props) {
  useGuiLanguage();
  const { token } = theme.useToken();
  return <div className={styles.settings} style={{ color: token.colorText, background: token.colorBgContainer,
    borderColor: token.colorBorderSecondary, borderRadius: token.borderRadiusLG }}>
    <p style={{ color: token.colorTextSecondary }}>{uiText('client.proxyWebSocket.description')}</p>
    {scope !== 'local' && <TransportSwitch api={api} scope="agentHub" />}
    {scope !== 'agentHub' && <TransportSwitch api={api} scope="local" />}
  </div>;
}

function TransportSwitch({ api, scope }: Required<Props>) {
  const { token } = theme.useToken();
  const description = useId();
  const [enabled, setEnabled] = useState<boolean>();
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const label = uiText(scope === 'local' ? 'client.proxyWebSocket.local' : 'client.proxyWebSocket.agentHub');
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
      <p id={description} style={{ color: token.colorTextSecondary }}>
        {uiText(scope === 'local' ? 'client.proxyWebSocket.restart' : 'client.proxyWebSocket.nextMessage')}
      </p>
      {failed && <div role="alert" className={styles.error} style={{ color: token.colorError }}>
        {enabled === undefined ? <>
          {uiText('client.workspaceActions.couldNotLoadSettingsPleaseTryAgain')}
          <Button size="small" onClick={() => setAttempt(value => value + 1)}>{uiText('client.terminal.retry')}</Button>
        </> : uiText('client.configEditor.couldNotSavePleaseTryAgain')}
      </div>}
    </div>
    <Switch size="small" checked={enabled ?? false} loading={pending} disabled={pending || enabled === undefined}
      aria-label={label} aria-describedby={description} onChange={next => void save(next)} />
  </section>;
}
