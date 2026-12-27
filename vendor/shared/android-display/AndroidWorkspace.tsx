import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Button, Spin, theme } from 'antd';
import { AlertTriangle, ChevronLeft, ChevronRight, Monitor, MonitorSmartphone, PanelLeftClose,
  Plus, RefreshCw, X } from 'lucide-react';
import { t, useLanguage } from '../localization/browserClient';
import { ChatDevices } from '../remote-chat/views/ChatDevices';
import { useChatSurfaceTheme } from '../remote-chat/views/useChatSurfaceTheme';
import type { ChatComputer, ComputerSystem } from '../remote-chat/devices';
import type { ComputerListRefresh } from '../remote-chat/ComputerSearchBar';
import type { Source } from './protocol';
import { TabStrip } from './windows/TabStrip';
import { DragPreview, usePreviewImage } from './windows/DragPreview';
import type { WindowOptions } from './windows/usePort';
import { useWorkspace, type Target, type Workspace } from './useWorkspace';
import { AppIcon, Applications } from './Applications';
import { DeviceManager, Devices } from './Devices';
import { AppInfo, DisplaySettings } from './Dialogs';
import { Player, useFullscreen } from './Player';
import { label, recall, save } from './model';
import styles from './workspace.module.less';

export interface WorkspaceProps {
  windows?: WindowOptions;
  scope: string;
  source: Source;
  hostName?: string;
  computers: ChatComputer[];
  chooseComputer: (id: string) => void;
  chooseLocal?: () => void;
  localSystem?: ComputerSystem;
  refreshHosts?: ComputerListRefresh;
  onBack: () => void;
}

function useSidebar() {
  const root = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(() => Number(recall('width')) || 264);
  const [collapsed, setCollapsed] = useState(false);
  const resize = (value: number) => {
    const max = Math.min(480, (root.current?.clientWidth || 840) - 312);
    const next = Math.max(224, Math.min(max, Math.round(value)));
    setWidth(next);
    save('width', String(next));
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !root.current) return;
    resize(event.clientX - root.current.getBoundingClientRect().left);
  };
  const splitter = <div className={styles.splitter} role="separator" aria-orientation="vertical"
    aria-label={label('resizePanel')} aria-valuemin={224} aria-valuemax={480} aria-valuenow={width}
    tabIndex={0} onPointerDown={event => {
      if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={move} onDoubleClick={() => resize(264)} onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        resize(width + (event.key === 'ArrowRight' ? 16 : -16));
      }
    }} />;
  return { root, width, collapsed, setCollapsed, splitter };
}

function Empty({ ws, source, manage }: { ws: Workspace; source: Source; manage: () => void }) {
  const loading = ws.loading || !!ws.busy;
  const ready = ws.device?.status === 'online';
  const issue = source.issue ? t(source.issue) : undefined;
  const hint = ws.device && !ready
    ? label(ws.device.status === 'unauthorized' ? 'unauthorized' : 'offline') : undefined;
  const heading = ws.opening ? label('start', { app: ws.opening.name }) : label(ready ? 'empty' : 'noDevice');
  return <div className={styles.empty} role="status">
    {loading ? <Spin /> : <div className={styles.illustration}><MonitorSmartphone /></div>}
    <strong>{issue || heading}</strong>
    {!loading && !issue && <>
      <p>{hint || label(ready ? 'emptyHint' : 'noDeviceHint')}</p>
      {!ready && <Button type="primary" icon={<Plus size="1.1em" />} onClick={manage}>{label('addDevice')}</Button>}
    </>}
  </div>;
}

function Waiting({ ws, image }: { ws: Workspace; image?: ImageData }) {
  const tab = ws.sessions.find(tab => tab.id === ws.preview?.id);
  if (tab && image) return <div className={styles.stage}>
    <DragPreview image={image} name={tab.app.name} />
  </div>;
  return <div role="status" className={styles.empty}>
    {tab ? <AppIcon app={tab.app} /> : <Spin />}
    <span>{tab ? label('moving', { app: tab.app.name }) : label('waiting')}</span>
  </div>;
}

export default function AndroidWorkspace(props: WorkspaceProps) {
  useLanguage();
  const { token } = theme.useToken();
  const surface = useChatSurfaceTheme();
  const pane = useSidebar();
  const ws = useWorkspace(props.scope, props.source.client, props.windows);
  const preview = usePreviewImage(ws);
  const screen = useFullscreen(ws);
  const prompt = !screen.full && ws.tabs.length > 0 ? ws.closing : undefined;
  const promptShown = props.windows?.promptShown;
  useEffect(() => {
    if (prompt) promptShown?.(prompt);
  }, [prompt, promptShown]);
  const title = ws.detached && ws.window ? label(ws.active ? 'windowName' : 'windowGroup',
    { number: ws.window.number, app: ws.active?.app.name ?? '' }) : '';
  useEffect(() => {
    if (title) document.title = title + ' · Remote AI';
  }, [title]);
  useEffect(() => {
    const token = ws.layout.pending?.token;
    if (!token || !ws.port) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      void ws.port?.act({ kind: 'cancel', token }).catch(() => undefined);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [ws.port, ws.layout.pending?.token]);
  const [devices, setDevices] = useState(false);
  const [hosts, setHosts] = useState(false);
  const [info, setInfo] = useState<Target>();
  const [settings, setSettings] = useState<Target>();
  const display = settings && ws.target(settings.app, settings.serial);
  const palette = { ...surface, '--side': pane.width + 'px', '--title': token.fontSizeHeading5 + 'px',
    '--metadata': token.fontSizeSM + 'px', '--selected': token.controlItemBgActive,
    '--hover': token.controlItemBgHover, '--accent': token.colorPrimary, fontSize: token.fontSize } as CSSProperties;
  const manage = () => setDevices(true);
  return <section ref={pane.root} className={styles.page} style={palette} aria-label={label('title')}>
    {!ws.detached && <aside className={styles.sidebar} hidden={pane.collapsed}>
      <header className={styles.head}>
        <div className={styles.crumbs}>
          <button type="button" onClick={props.onBack} aria-label={t('client.discovery.back')}>
            <ChevronLeft size="1.15em" />{t('client.discovery.title')}
          </button>
          <button type="button" className={styles.host} onClick={() => setHosts(true)}
            aria-label={t('client.settings.chooseAComputer')} title={props.hostName}>
            <Monitor size="1em" /><span>{props.hostName || t('client.settings.chooseAComputer')}</span>
            <ChevronRight size="1em" />
          </button>
        </div>
        <div className={styles.title}><h1>{label('title')}</h1>
          <button type="button" className={styles.action} onClick={ws.refresh} aria-label={label('refresh')}
            disabled={!ws.client || ws.catalog.loading} title={label('refresh')}><RefreshCw /></button>
          <button type="button" className={styles.action} onClick={() => pane.setCollapsed(true)}
            aria-label={label('collapse')} title={label('collapse')}><PanelLeftClose /></button>
        </div>
        <Devices workspace={ws} manage={manage} />
      </header>
      <Applications workspace={ws} info={setInfo} settings={setSettings} />
    </aside>}
    {!ws.detached && !pane.collapsed && pane.splitter}
    <section className={styles.main}>
      {!screen.full && <TabStrip ws={ws} expand={pane.collapsed ? () => pane.setCollapsed(false) : undefined} />}
      {ws.failure && <div className={styles.warning} role="alert">
        <AlertTriangle size="1.25em" aria-hidden="true" /><span>{label(ws.failure)}</span>
        <button type="button" className={styles.action} aria-label={label('cancel')} onClick={ws.port?.dismiss}>
          <X />
        </button>
      </div>}
      {ws.error && <div className={styles.warning} role="alert">
        <AlertTriangle size="1.25em" aria-hidden="true" />
        <span>{label(ws.error)}</span>
        <Button size="small" onClick={ws.refresh} aria-label={label('retry')}>{label('retry')}</Button>
      </div>}
      {ws.active && ws.client ? <Player key={ws.active.id} client={ws.client} workspace={ws} session={ws.active}
        screen={screen} settings={setSettings} preview={preview} />
        : ws.detached ? <Waiting ws={ws} image={preview} /> : <Empty ws={ws} source={props.source} manage={manage} />}
      {ws.active && ws.opening && <div role="status" className={styles.notice}>
        <Spin size="small" />{label('start', { app: ws.opening.name })}
      </div>}
    </section>
    {devices && <DeviceManager workspace={ws} close={() => setDevices(false)} />}
    {hosts && <ChatDevices devices={props.computers} refresh={props.refreshHosts} localSystem={props.localSystem}
      chooseLocal={props.chooseLocal && (() => { setHosts(false); props.chooseLocal?.(); })}
      choose={id => { setHosts(false); props.chooseComputer(id); }} onClose={() => setHosts(false)} />}
    {info && <AppInfo target={ws.target(info.app, info.serial)} close={() => setInfo(undefined)} />}
    {display && <DisplaySettings target={display} initial={ws.configFor(display)} close={() => setSettings(undefined)}
      apply={config => { setSettings(undefined); ws.open(display, config); }} />}
  </section>;
}
