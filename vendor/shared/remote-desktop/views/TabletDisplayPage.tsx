import { Button, Spin, theme } from 'antd';
import { ChevronLeft, Monitor, RefreshCw, Tablet, Usb, Wifi } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import type { ChatComputer } from '../../remote-chat/devices';
import { t, useLanguage } from '../../localization/browserClient';
import { tabletHosts, tabletPolicies, tabletTargets, type TabletOperations,
  type TabletPolicy, type TabletStatus } from '../tablet';
import { useTabletControls, useTabletDevice, useTabletHost, useTabletModes,
  type TabletConnection, type TabletError } from './useTabletControls';
import './tabletDisplay.less';

interface Props {
  devices: readonly ChatComputer[];
  phones: readonly ChatComputer[];
  connect: TabletConnection;
  onBack: () => void;
  login?: () => void;
  refresh?: () => void;
  initialHost?: string;
  local?: { computer: ChatComputer; operations: TabletOperations; settings: ReactNode };
}

function Issue({ issue, retry }: { issue: TabletError; retry: () => void }) {
  return <div className="td-row td-error">
    <span role="alert">{t(issue)}</span>
    <Button onClick={retry}>{t('client.tabletDisplay.retry')}</Button>
  </div>;
}

function DevicePicker({ label, items, selected, choose, icon, disabled }: {
  label: string; items: ChatComputer[]; selected?: string; choose: (id: string) => void;
  icon: ReactNode; disabled?: boolean;
}) {
  return <div className="td-group">
    <h3>{label}</h3>
    <div className="td-card td-devices" role="radiogroup" aria-label={label}>
      {items.map(device => <label key={device.deviceId} className="td-choice">
        {icon}<span>{device.name}</span>
        <input type="radio" name={label} checked={device.deviceId === selected} disabled={disabled}
          onChange={() => choose(device.deviceId)} />
      </label>)}
    </div>
  </div>;
}

export function TabletDisplayPage({ devices, phones, connect, onBack, login, refresh, initialHost, local }: Props) {
  useLanguage();
  const { token } = theme.useToken();
  const hosts = tabletHosts(local ? [local.computer, ...devices.filter(d => d.deviceId !== local.computer.deviceId)]
    : devices);
  const { selected, choose } = useTabletDevice(hosts, initialHost);
  const self = selected && selected.deviceId === local?.computer.deviceId ? local : undefined;
  const variables = {
    '--td-ink': token.colorText, '--td-muted': token.colorTextSecondary,
    '--td-surface': token.colorBgContainer, '--td-border': token.colorBorderSecondary,
    '--td-accent': token.colorPrimary, '--td-soft': token.colorPrimaryBg, '--td-danger': token.colorError,
    '--td-canvas': token.colorBgLayout, '--td-title': token.fontSizeHeading5 + 'px',
    fontSize: token.fontSize,
  } as CSSProperties;
  return <section style={variables} className="tablet-display">
    <header>
      <button type="button" aria-label={t('client.discovery.back')} onClick={onBack}>
        <ChevronLeft size={18} />{t('client.discovery.title')}
      </button>
      <h1>{t('client.tabletDisplay.title')}</h1>
      {refresh && !login && <button type="button" aria-label={t('client.app.refreshDeviceList')} onClick={refresh}>
        <RefreshCw size={16} />
      </button>}
    </header>
    <div className="td-scroll"><div className="td-content">
      <div className="td-intro">
        <div className="td-icon"><Tablet size={26} style={{ transform: 'rotate(90deg)' }} /></div>
        <div><h2>{t('client.tabletDisplay.host')}</h2><p>{t('client.tabletDisplay.hostReady')}</p></div>
      </div>
      {login ? <div className="td-card td-login">
        <p>{t('client.app.pleaseSignInFirst')}</p>
        <Button type="primary" onClick={login}>{t('client.lounge.login')}</Button>
      </div> : !hosts.length ? <p className="td-card">{t('client.tabletDisplay.noPc')}</p> : <>
        <DevicePicker label={t('client.tabletDisplay.hostSelect')} items={hosts} selected={selected?.deviceId}
          choose={choose} icon={<Monitor size={17} />} />
        {selected ? <Host key={selected.deviceId} id={selected.deviceId} local={self?.operations}
          connect={connect} phones={phones} /> : <p role="status">{t('client.settings.chooseAComputer')}</p>}
        {self?.settings}
      </>}
    </div></div>
  </section>;
}

function Host({ id, local, connect, phones }: Pick<Props, 'phones' | 'connect'> & {
  id: string; local?: TabletOperations;
}) {
  const { client, issue, retry } = useTabletHost(id, connect, local);
  if (issue) return <Issue issue={issue} retry={retry} />;
  if (!client) return <Loading>{t('client.tabletDisplay.inactive')}</Loading>;
  return <Controls client={client} phones={phones} />;
}

function Loading({ children }: { children: ReactNode }) {
  return <div className="td-row" role="status"><Spin size="small" />{children}</div>;
}

function Controls({ client, phones }: { client: TabletOperations; phones: readonly ChatComputer[] }) {
  const { status, issue, pending, run, retry } = useTabletControls(client);
  const devices = tabletTargets(phones);
  const { selected, choose } = useTabletDevice(devices);
  const idle = status?.state === 'ended';
  const probe = useTabletModes(client, idle ? selected?.deviceId : undefined);
  const items = devices.map(item => {
    if (item.deviceId !== selected?.deviceId || !probe.info?.displayName || item.name !== probe.info.model) return item;
    return { ...item, name: probe.info.displayName };
  });
  const failure = issue && <Issue issue={issue} retry={retry} />;
  if (!status) return failure || <Loading>{t('client.tabletDisplay.inactive')}</Loading>;
  if (status.state !== 'ended') return <>
    <Active status={status} client={client} />
    {failure}
    <Button className="td-start" danger loading={pending} onClick={() => void run()}>
      {t('client.tabletDisplay.stop')}
    </Button>
  </>;
  if (!items.length) return <p className="td-card" role="status">{t('client.tabletDisplay.noTablet')}</p>;
  return <>
    <DevicePicker items={items} label={t('client.tabletDisplay.tablet')} icon={<Tablet size={17} />}
      selected={selected?.deviceId} choose={choose} disabled={pending} />
    {selected ? <Setup key={selected.deviceId} deviceId={selected.deviceId} probe={probe}
      pending={pending} run={run} failure={failure} /> : <p role="status">{t('client.tabletDisplay.select')}</p>}
  </>;
}

function Setup({ deviceId, probe, pending, run, failure }: {
  deviceId: string; probe: ReturnType<typeof useTabletModes>; pending: boolean;
  run: ReturnType<typeof useTabletControls>['run']; failure: ReactNode;
}) {
  const { info, retry, issue } = probe;
  const [index, select] = useState(0);
  const [policy, change] = useState<TabletPolicy>('auto');
  const mode = info?.modes[index] ?? info?.modes[0];
  return <>
    <div className="td-group">
      <h3 id="td-route">{t('client.tabletDisplay.transport')}</h3>
      <div className="td-card">
        <div className="td-policies" role="radiogroup" aria-labelledby="td-route">
          {tabletPolicies.map(option => <label key={option.key}>
            <input type="radio" name="tablet-policy" disabled={pending}
              checked={option.key === policy} onChange={() => change(option.key)} />
            <span>{t(option.label)}</span>
          </label>)}
        </div>
        <p>{t(tabletPolicies.find(entry => entry.key === policy)!.hint)}</p>
      </div>
    </div>
    <div className="td-group">
      <h3 id="td-modes">{t('client.tabletDisplay.displayMode')}</h3>
      <div className="td-card" role="radiogroup" aria-labelledby="td-modes">
        {issue ? <Issue issue={issue} retry={retry} /> : !info ?
          <Loading>{t('client.tabletDisplay.checking')}</Loading> : <>
            {info.modes.map((item, i) => <label key={i} className="td-choice">
              <span>{t('client.tabletDisplay.mode', { ...item })}
                {i === 0 && <strong>{t('client.tabletDisplay.maximum')}</strong>}
              </span>
              <input type="radio" name="tablet-mode" disabled={pending}
                checked={item === mode} onChange={() => select(i)} />
            </label>)}
            <p>{t('client.tabletDisplay.screenHint')}</p>
          </>}
      </div>
    </div>
    {failure}
    <Button type="primary" className="td-start" loading={pending} disabled={!mode}
      onClick={() => { if (mode) void run({ deviceId, policy, mode }); }}>
      {t(pending ? 'client.tabletDisplay.connecting' : 'client.tabletDisplay.connect')}
    </Button>
  </>;
}

function RefreshRate({ status, client }: { status: TabletStatus; client: TabletOperations }) {
  const { deviceId, mode, hz } = status;
  const [pending, wait] = useState(false);
  const [failed, fail] = useState(false);
  if (!hz || !mode || hz + 1 >= mode.fps) return null;
  if (!status.canRefresh || status.route !== 'usb' || !deviceId) {
    return <p role="alert">{t('client.tabletDisplay.limited')}</p>;
  }
  const refresh = async () => {
    wait(true);
    fail(false);
    try { await client.refresh(deviceId); }
    catch { fail(true); }
    finally { wait(false); }
  };
  return <div className="td-row td-refresh">
    <p role="alert">{t(failed ? 'client.tabletDisplay.refreshFailed' : 'client.tabletDisplay.refreshHint')}</p>
    <Button loading={pending} onClick={() => void refresh()}>{t('client.tabletDisplay.refresh', { hz: mode.fps })}</Button>
  </div>;
}

function Active({ status, client }: { status: TabletStatus; client: TabletOperations }) {
  const { route, mode, hz, decoded, fps, bitrate } = status;
  return <div className="td-card td-host">
    <div className="td-row">
      <Tablet size={20} /><h2>{status.name}</h2>
      <strong role="status">{t(`client.tabletDisplay.${status.state}` as const)}</strong>
    </div>
    {mode && <div className="td-host-stats">
      <span>{t('client.tabletDisplay.mode', { ...mode })}</span>
      {route && <span aria-label={t('client.tabletDisplay.link')}>{route === 'usb' ?
        <><Usb size={15} /> USB</> : <><Wifi size={15} /> {t('client.tabletDisplay.lan')}</>}</span>}
    </div>}
    {route && <div className="td-host-stats">
      {!!hz && <span>{t('client.tabletDisplay.actual', { hz: hz.toFixed(1) })}</span>}
      <span>{t('client.tabletDisplay.sent', { fps: fps ?? 0 })}</span>
      {decoded != null && <span>{t('client.tabletDisplay.decoded', { fps: decoded.toFixed(1) })}</span>}
      <span>{t('client.tabletDisplay.bitrate', { mbps: ((bitrate ?? 0) / 1e6).toFixed(1) })}</span>
    </div>}
    <RefreshRate key={status.deviceId} status={status} client={client} />
    <p>{t('client.tabletDisplay.hostHint')}</p>
  </div>;
}
