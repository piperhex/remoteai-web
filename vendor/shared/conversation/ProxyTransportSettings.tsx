import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Input, Switch, theme } from 'antd';
import { uiText } from '../localization/uiText';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import { validWebSocketIdleMinutes, type GuiSettingsClient, type ProxyScope, type ProxyToggleApi, type SettingsStore }
  from '../remote-chat/guiSettings';
import styles from './ProxyTransportSettings.module.less';

type Props = { api: Pick<GuiSettingsClient, 'webSockets' | 'imageReuse' | 'webSocketIdleMinutes'>; scope?: ProxyScope };
type SwitchProps = {
  api: ProxyToggleApi; scope: ProxyScope; label: string; hint?: string; describedBy?: string; children?: ReactNode;
};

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
        label={uiText('client.proxyWebSocket.agentHub')} hint={uiText('client.proxyWebSocket.nextMessage')}>
        <WebSocketIdleTime api={api.webSocketIdleMinutes} />
      </TransportSwitch>}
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

function isToggle(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

// Only accept a confirmed value from the selected host. Ignore late replies after changing devices.
function useProxySetting<T extends boolean | number>(api: SettingsStore<T>, valid: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>();
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  useEffect(() => {
    const current = ++revision.current;
    setValue(undefined);
    setFailed(false);
    setPending(true);
    void api.read().then(result => {
      if (current !== revision.current) return;
      if (valid(result)) setValue(result);
      else setFailed(true);
    }).catch(() => {
      if (current === revision.current) setFailed(true);
    }).finally(() => {
      if (current === revision.current) setPending(false);
    });
    return () => { revision.current++; };
  }, [api, valid, attempt]);

  async function save(next: T) {
    if (pending || value === undefined || next === value || !valid(next)) return;
    const current = ++revision.current;
    setPending(true);
    setFailed(false);
    try {
      const saved = await api.write(next);
      if (current !== revision.current) return;
      if (saved === next) setValue(saved);
      else setFailed(true);
    } catch {
      if (current === revision.current) setFailed(true);
    } finally {
      if (current === revision.current) setPending(false);
    }
  }

  const retry = () => setAttempt(count => count + 1);
  return { value, pending, failed, retry, save };
}

function SettingError({ retry, invalid }: { retry?: () => void; invalid?: boolean }) {
  const { token } = theme.useToken();
  return <div role="alert" className={styles.error} style={{ color: token.colorError }}>
    {retry ? <>
      {uiText('client.workspaceActions.couldNotLoadSettingsPleaseTryAgain')}
      <Button size="small" onClick={retry}>{uiText('client.terminal.retry')}</Button>
    </> : uiText(invalid ? 'client.proxyWebSocket.idleInvalid' : 'client.configEditor.couldNotSavePleaseTryAgain')}
  </div>;
}

function TransportSwitch({ api, scope, label, hint, describedBy, children }: SwitchProps) {
  const { token } = theme.useToken();
  const description = useId();
  const store = useMemo<SettingsStore<boolean>>(() => ({
    read: () => api.read(scope),
    write: enabled => api.write(scope, enabled),
  }), [api, scope]);
  const { value, pending, failed, retry, save } = useProxySetting(store, isToggle);
  return <>
    <section className={styles.row} style={{ borderColor: token.colorBorderSecondary }}>
      <div>
        <h3>{label}</h3>
        {hint && <p id={description} style={{ color: token.colorTextSecondary }}>{hint}</p>}
        {failed && <SettingError retry={value === undefined ? retry : undefined} />}
      </div>
      <Switch size="small" checked={value ?? false} loading={pending} disabled={pending || value === undefined}
        aria-label={label} aria-describedby={describedBy ?? description} onChange={next => void save(next)} />
    </section>
    {value && children}
  </>;
}

function WebSocketIdleTime({ api }: { api: SettingsStore<number> }) {
  const { token } = theme.useToken();
  const id = useId();
  const { value, pending, failed, retry, save } = useProxySetting(api, validWebSocketIdleMinutes);
  const [draft, setDraft] = useState<string>();
  const invalid = draft !== undefined && (!/^\d+$/.test(draft) || !validWebSocketIdleMinutes(Number(draft)));
  const error = invalid || (failed && draft === undefined);

  async function commit() {
    if (draft === undefined || invalid) return;
    await save(Number(draft));
    setDraft(undefined);
  }

  return <div className={styles.idle}>
    <div>
      <label htmlFor={id}>{uiText('client.proxyWebSocket.idleDisconnect')}</label>
      <div id={id + '-hint'}>
        {error ? <SettingError invalid={invalid} retry={value === undefined ? retry : undefined} />
          : <p style={{ color: token.colorTextSecondary }}>{uiText('client.proxyWebSocket.idleHint')}</p>}
      </div>
    </div>
    <Input id={id} inputMode="numeric" value={draft ?? value ?? ''} disabled={pending || value === undefined}
      suffix={<span style={{ color: token.colorTextSecondary }}>{uiText('client.composer.minutes')}</span>}
      aria-invalid={invalid} aria-describedby={id + '-hint'} status={error ? 'error' : undefined}
      onChange={event => setDraft(event.target.value)}
      onPressEnter={event => { event.preventDefault(); if (!invalid) event.currentTarget.blur(); }}
      onBlur={() => void commit()} />
  </div>;
}
