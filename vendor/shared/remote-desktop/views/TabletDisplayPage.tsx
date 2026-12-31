import { Button, Popover, Space, Spin, Switch, theme } from 'antd';
import { resources as desktopText } from '@remoteai/i18n/desktop';
import {
  ArrowDownLeft, ArrowUpRight, Cable, ChevronLeft, ChevronRight, CircleCheck, CircleEllipsis, Gauge, Layers,
  Monitor, MonitorUp, Radio, RefreshCw, ScreenShare, ScreenShareOff, Tablet, Timer, Usb, Wifi,
} from 'lucide-react';
import {
  createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode,
} from 'react';
import type { ChatComputer } from '../../remote-chat/devices';
import { t, useLanguage } from '../../localization/browserClient';
import { tabletHosts, tabletPolicies, tabletTargets, type TabletOperations,
  type TabletPolicy, type TabletStatus } from '../tablet';
import { useTabletControls, useTabletDevice, useTabletHost, useTabletModes,
  type TabletConnection, type TabletError } from './useTabletControls';
import { TabletIllustration } from './TabletIllustration';
import './tabletDisplay.less';

type PermissionIssue = (retry: ReactNode) => ReactNode;

interface Props {
  devices: readonly ChatComputer[];
  phones: readonly ChatComputer[];
  connect: TabletConnection;
  onBack: () => void;
  login?: () => void;
  refresh?: () => void;
  initialHost?: string;
  local?: {
    computer: ChatComputer;
    operations: TabletOperations;
    settings: ReactNode;
    macPermissionIssue?: PermissionIssue;
  };
}

// Only the selected host can provide a local system permission action.
const LocalMacPermissionIssue = createContext<PermissionIssue | undefined>(undefined);

function RemoteMacPermissionIssue() {
  return <>
    <span role="alert">{t('client.tabletDisplay.macPermissions')}</span>
    <Popover trigger="click" placement="topRight" title={<Space size={4}>
      {t('client.desktopRemoteSettings.remoteSettings')}<ChevronRight size="1em" aria-hidden />
      {t('client.desktopMacPermissions.macPermissions')}
    </Space>} styles={{ root: { maxWidth: 'min(400px, 90vw)' } }} content={
      <Space direction="vertical" size="small">
        <div>{t('client.desktopMacPermissions.allowThesePermissionsForRemoteAiThenReconnectIfThe')}</div>
        <div>{t('client.remoteDesktop.ifAnUpdateOrRenamePreventsConnectionTryRepairingPermissions')}</div>
      </Space>}>
      <Button>{t('client.mobile.viewDetails')}</Button>
    </Popover>
  </>;
}

function Issue({ issue, retry }: { issue: TabletError; retry: () => void }) {
  const local = useContext(LocalMacPermissionIssue);
  const permissionDenied = issue === 'client.tabletDisplay.macPermissions';
  const button = <Button onClick={retry}>{t('client.tabletDisplay.retry')}</Button>;
  if (permissionDenied && local) return local(button);
  return <div className="td-row td-error">
    {permissionDenied ? <RemoteMacPermissionIssue /> : <span role="alert">{t(issue)}</span>}
    {button}
  </div>;
}

function DevicePicker({ label, items, selected, choose, icon, disabled, localId, settings }: {
  label: string; items: ChatComputer[]; selected?: string; choose: (id: string) => void;
  icon: ReactNode; disabled?: boolean; localId?: string; settings?: ReactNode;
}) {
  return <div className="td-card td-group">
    <div className="td-row td-section-title"><h3>{label}</h3>{settings}</div>
    <div className="td-devices" role="radiogroup" aria-label={label}>
      {items.map(device => <label key={device.deviceId} className="td-choice">
        <span className="td-device-icon">{icon}</span>
        <span className="td-name">{device.name}</span>
        {device.deviceId === localId && device.name !== t('client.tabletDisplay.local') &&
          <span className="td-tag">{t('client.tabletDisplay.local')}</span>}
        <input type="radio" name={label} checked={device.deviceId === selected} disabled={disabled}
          onChange={() => choose(device.deviceId)} />
        <CircleCheck className="td-check" aria-hidden="true" />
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
    '--td-heading': token.fontSizeHeading3 + 'px', '--td-secondary': token.fontSizeSM + 'px',
    '--td-hover': token.colorFillQuaternary, '--td-mark': token.colorTextLightSolid,
    '--td-outline': token.colorBorder, '--td-primary-text': token.colorPrimaryText,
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
        <div><h2>{t('client.tabletDisplay.host')}</h2><p>{t('client.tabletDisplay.hostReady')}</p></div>
        <TabletIllustration />
      </div>
      {login ? <div className="td-card td-login">
        <p>{t('client.app.pleaseSignInFirst')}</p>
        <Button type="primary" onClick={login}>{t('client.lounge.login')}</Button>
      </div> : !hosts.length ? <p className="td-card">{t('client.tabletDisplay.noPc')}</p> :
      <div className="td-workspace">
        <DevicePicker label={t('client.tabletDisplay.hostSelect')} items={hosts} selected={selected?.deviceId}
          choose={choose} icon={<Monitor />} localId={local?.computer.deviceId} settings={self?.settings} />
        <LocalMacPermissionIssue.Provider value={self?.macPermissionIssue}>
          {selected ? <Host key={selected.deviceId} id={selected.deviceId} local={self?.operations}
            connect={connect} phones={phones} /> : <Notice>{t('client.settings.chooseAComputer')}</Notice>}
        </LocalMacPermissionIssue.Provider>
      </div>}
    </div></div>
  </section>;
}

function Host({ id, local, connect, phones }: Pick<Props, 'phones' | 'connect'> & {
  id: string; local?: TabletOperations;
}) {
  const { client, issue, retry } = useTabletHost(id, connect, local);
  if (issue) return <Notice><Issue issue={issue} retry={retry} /></Notice>;
  if (!client) return <Notice><Loading>{t('client.tabletDisplay.inactive')}</Loading></Notice>;
  return <Controls client={client} phones={phones} />;
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="td-card td-panel td-notice" role="status">{children}</div>;
}

function Loading({ children }: { children: ReactNode }) {
  return <div className="td-row" role="status"><Spin size="small" />{children}</div>;
}

function Controls({ client, phones }: { client: TabletOperations; phones: readonly ChatComputer[] }) {
  const language = useLanguage();
  const { status, issue, pending, changingTools, run, retry } = useTabletControls(client);
  const devices = tabletTargets(phones);
  const { selected, choose } = useTabletDevice(devices);
  const idle = status?.state === 'ended';
  const probe = useTabletModes(client, idle ? selected?.deviceId : undefined);
  const items = devices.map(item => {
    if (item.deviceId !== selected?.deviceId || !probe.info?.displayName || item.name !== probe.info.model) return item;
    return { ...item, name: probe.info.displayName };
  });
  const failure = issue && <Issue issue={issue} retry={retry} />;
  if (!status) return <Notice>{failure || <Loading>{t('client.tabletDisplay.inactive')}</Loading>}</Notice>;
  if (status.state !== 'ended') return <div className="td-card td-panel">
    <Active status={status}>
      {status.toolsVisible != null && <div className="td-row td-tools">
        <CircleEllipsis aria-hidden="true" />
        <label htmlFor="td-ball">{desktopText[language]['settings.floatingBubble.enabled']}</label>
        <Switch id="td-ball" checked={status.toolsVisible} loading={changingTools}
          disabled={pending || status.state !== 'connected'} onChange={visible => void run({ visible })} />
      </div>}
    </Active>
    <RefreshRate key={status.deviceId} status={status} client={client} />
    <p>{t('client.tabletDisplay.hostHint')}</p>
    {failure}
    <Button className="td-start" danger icon={<ScreenShareOff />} loading={pending} disabled={changingTools}
      onClick={() => void run()}>
      {t('client.tabletDisplay.stop')}
    </Button>
  </div>;
  if (!items.length) return <Notice>{failure || <><Tablet />{t('client.tabletDisplay.noTablet')}</>}</Notice>;
  return <>
    <DevicePicker items={items} label={t('client.tabletDisplay.tablet')} icon={<Tablet />}
      selected={selected?.deviceId} choose={choose} disabled={pending} />
    {selected ? <Setup key={selected.deviceId} deviceId={selected.deviceId} probe={probe}
      pending={pending} run={run} failure={failure} /> : <Notice>{t('client.tabletDisplay.select')}</Notice>}
  </>;
}

const transportIcons = { auto: Cable, usb: Usb, lan: Wifi };

function Transport({ policy, change, pending }: {
  policy: TabletPolicy; change: (value: TabletPolicy) => void; pending: boolean;
}) {
  return <div className="td-group">
    <h3 id="td-route">{t('client.tabletDisplay.transport')}</h3>
    <div className="td-policies" role="radiogroup" aria-labelledby="td-route" aria-describedby="td-route-hint">
      {tabletPolicies.map(option => {
        const Icon = transportIcons[option.key];
        return <label key={option.key}>
          <input type="radio" name="tablet-policy" disabled={pending}
            checked={option.key === policy} onChange={() => change(option.key)} />
          <span><Icon aria-hidden="true" />{t(option.label)}</span>
        </label>;
      })}
    </div>
    <p id="td-route-hint">{t(tabletPolicies.find(entry => entry.key === policy)!.hint)}</p>
  </div>;
}

function Setup({ deviceId, probe, pending, run, failure }: {
  deviceId: string; probe: ReturnType<typeof useTabletModes>; pending: boolean;
  run: ReturnType<typeof useTabletControls>['run']; failure: ReactNode;
}) {
  const { info, retry, issue } = probe;
  const panel = useRef<HTMLDivElement>(null);
  const [index, select] = useState(0);
  const [policy, change] = useState<TabletPolicy>('auto');
  const mode = info?.modes[index] ?? info?.modes[0];
  const failureReady = !!failure && !!(info || issue);
  useLayoutEffect(() => {
    // The modes arrive after a failed connection and can push its recovery actions below the fold.
    if (failureReady) panel.current?.querySelector(':scope > .td-error')?.scrollIntoView?.({ block: 'nearest' });
  }, [failureReady]);
  return <div className="td-card td-panel" ref={panel}>
    <Transport policy={policy} change={change} pending={pending} />
    <div className="td-group">
      <h3 id="td-modes">{t('client.tabletDisplay.displayMode')}</h3>
      {issue ? <Issue issue={issue} retry={retry} /> : !info ?
        <Loading>{t('client.tabletDisplay.checking')}</Loading> : <>
          <div className="td-modes" role="radiogroup" aria-labelledby="td-modes" aria-describedby="td-mode-hint">
            {info.modes.map((item, i) => <label key={i} className="td-choice">
              <span className="td-name">{t('client.tabletDisplay.mode', { ...item })}</span>
              {i === 0 && <strong className="td-tag">{t('client.tabletDisplay.maximum')}</strong>}
              <input type="radio" name="tablet-mode" disabled={pending}
                checked={item === mode} onChange={() => select(i)} />
              <CircleCheck className="td-check" aria-hidden="true" />
            </label>)}
          </div>
          <p id="td-mode-hint">{t('client.tabletDisplay.screenHint')}</p>
        </>}
    </div>
    {failure}
    <Button type="primary" icon={<ScreenShare />} className="td-start" loading={pending} disabled={!mode}
      onClick={() => { if (mode) void run({ deviceId, policy, mode }); }}>
      {t(pending ? 'client.tabletDisplay.connecting' : 'client.tabletDisplay.connect')}
    </Button>
  </div>;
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
    <Button loading={pending} onClick={() => void refresh()}>
      {t('client.tabletDisplay.refresh', { hz: mode.fps })}
    </Button>
  </div>;
}

function Active({ status, children }: { status: TabletStatus; children: ReactNode }) {
  const { route, mode, codec } = status;
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Connecting from the bottom of a short window should reveal the device and controls once.
    const scroll = host.current?.closest('.td-scroll');
    if (scroll) scroll.scrollTop = 0;
  }, [status.deviceId]);
  return <div className="td-host" ref={host}>
    <div className="td-row td-live">
      <span className="td-device-icon"><Tablet /></span><h2>{status.name}</h2>
      <strong className="td-tag" role="status">{t(`client.tabletDisplay.${status.state}` as const)}</strong>
    </div>
    {mode && <div className="td-host-mode">
      <span>{t('client.tabletDisplay.mode', { ...mode })}</span>
      {route && <span aria-label={t('client.tabletDisplay.link')}>{route === 'usb' ?
        <><Usb size={15} /> USB</> : <><Wifi size={15} /> {t('client.tabletDisplay.lan')}</>}</span>}
      {codec && <span>{codec === 'h265' ? 'H.265' : 'H.264'}</span>}
    </div>}
    {children}
    {route && <ConnectionStats status={status} />}
  </div>;
}

function ConnectionStats({ status }: { status: TabletStatus }) {
  const { hz, received, decoded, fps, bitrate, decodeMs, decodePending } = status;
  return <div className="td-group">
    <h3>{t('client.remoteDesktop.connectionStats')}</h3>
    <div className="td-host-stats">
      {!!hz && <span><Gauge />{t('client.tabletDisplay.actual', { hz: hz.toFixed(1) })}</span>}
      {bitrate != null &&
        <span><ArrowUpRight />{t('client.tabletDisplay.bitrate', { mbps: (bitrate / 1e6).toFixed(1) })}</span>}
      {fps != null && <span><MonitorUp />{t('client.tabletDisplay.sent', { fps })}</span>}
      {received != null &&
        <span><ArrowDownLeft />{t('client.tabletDisplay.received', { fps: received.toFixed(1) })}</span>}
      {decoded != null && <span><Radio />{t('client.tabletDisplay.decoded', { fps: decoded.toFixed(1) })}</span>}
      {decodeMs != null && <span><Timer />{t('client.tabletDisplay.latency', { ms: decodeMs.toFixed(1) })}</span>}
      {decodePending != null && <span><Layers />{t('client.tabletDisplay.pending', { count: decodePending })}</span>}
    </div>
  </div>;
}
