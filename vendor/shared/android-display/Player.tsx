import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ConfigProvider, Spin } from 'antd';
import { Maximize2, RefreshCw } from 'lucide-react';
import { saveLoungeImage } from '../lounge/saveImage';
import { t } from '../localization/browserClient';
import { imeKey } from './ime';
import { KeymapDialog } from './KeymapDialog';
import { adaptiveSize, label, scaledSize } from './model';
import type { AndroidClient, DisplayConfig, Session, Size } from './protocol';
import { ResizeHandles } from './ResizeHandles';
import { previewBox } from './resolution';
import { Toolbar, type Action } from './Toolbar';
import { useVideo } from './useVideo';
import { DragPreview, usePreviewSource } from './windows/DragPreview';
import type { Target, Workspace } from './useWorkspace';
import styles from './workspace.module.less';

interface Props {
  client: AndroidClient;
  session: Session;
  workspace: Workspace;
  screen: ReturnType<typeof useFullscreen>;
  preview?: ImageData;
  settings: (target: Target) => void;
}

export function useFullscreen(ws: Workspace) {
  const panel = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const native = ws.detached && ws.port?.native ? ws.port : undefined;
  // A native window can outlive a renderer reload. Keep its fullscreen state
  // with the workspace, just like always-on-top.
  const full = native ? !!ws.window?.fullscreen : expanded;
  const leave = useCallback(() => {
    if (!full) return;
    if (native) {
      void native.act({ kind: 'fullscreen', enabled: false }).catch(() => undefined);
      return;
    }
    if (document.fullscreenElement && document.fullscreenElement === panel.current) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setExpanded(false);
  }, [native, full]);
  const empty = !ws.active;
  useEffect(() => {
    if (ws.closing || empty) leave();
  }, [ws.closing, empty, leave]);
  useEffect(() => {
    const change = () => setExpanded(!!panel.current && document.fullscreenElement === panel.current);
    const escape = (event: KeyboardEvent) => {
      if (full && event.key === 'Escape' && !imeKey(event)) {
        event.stopPropagation();
        leave();
      }
    };
    document.addEventListener('fullscreenchange', change);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('fullscreenchange', change);
      document.removeEventListener('keydown', escape, true);
    };
  }, [full, leave]);
  const toggle = () => {
    if (full) return leave();
    if (native) {
      void native.act({ kind: 'fullscreen', enabled: true }).catch(() => undefined);
      return;
    }
    // WebViews may deny browser full screen. The in-page fallback still expands the selected panel.
    setExpanded(true);
    if (panel.current?.requestFullscreen) void panel.current.requestFullscreen().catch(() => undefined);
  };
  return { panel, full, toggle, leave };
}

export function Player({ client, session, workspace: ws, settings, screen, preview }: Props) {
  const [zoom, setZoom] = useState(0);
  const [draft, setDraft] = useState<Size>();
  const [stats, setStats] = useState(false);
  const [captureError, setCaptureError] = useState(false);
  const [mappingScope, setMappingScope] = useState<string>();
  const frozen = !!ws.outgoing?.ids.includes(session.id);
  const incoming = ws.incoming?.active === session.id ? ws.incoming.token : undefined;
  const multiple = ws.layout.windows.some(view => view.id !== ws.window?.id && !!view.selected);
  const video = useVideo(client, session, { visible: ws.visible, port: ws.port, frozen, ticket: incoming,
    multiple, resizeToFit: ws.resizeToFit, resizing: !!draft || ws.busy,
    keymapKey: [ws.scope, session.serial, 'keymap', session.app.package].join('/'),
    volumeKey: [ws.scope, session.serial, 'volume', session.app.package].join('/') });
  const target = { app: session.app, serial: session.serial, session };
  const size = scaledSize(video.size ?? session.config, video.space, zoom);
  const bounds = draft ? previewBox(session.config, draft, size, zoom ? undefined : video.space) : undefined;
  const restart = () => ws.open(target, undefined, true);
  const rotate = (config: DisplayConfig) => {
    if (!config.fit) return ws.open(target, config);
    const next = adaptiveSize(config.width > config.height, video.space, window.devicePixelRatio || 1);
    ws.open(target, { ...config, ...next });
  };
  const act = (action: Action) => {
    if (action === 'stats') return setStats(!stats);
    if (action === 'fullscreen') return screen.toggle();
    if (action === 'restart') return restart();
    if (action === 'keymap') { screen.leave(); return setMappingScope(ws.scope); }
    if (action === 'settings') { screen.leave(); return settings(target); }
    if (action === 'capture' && video.canvas.current) {
      setCaptureError(false);
      const image = video.canvas.current.toDataURL('image/png');
      void saveLoungeImage(image).catch(() => setCaptureError(true));
    }
  };
  const ready = !!video.size && !video.error;
  usePreviewSource(ws, video.canvas, ready);
  const still = !ready && !video.error && preview;
  const retry = session.connected ? video.retry : restart;
  const recovering = ws.reconnecting === session.id;
  return <div className={styles.player} ref={screen.panel} data-full={screen.full}>
    <ConfigProvider getPopupContainer={() => screen.panel.current ?? document.body}>
      <div className={styles.controls} data-locked={frozen || !!incoming}
        ref={node => { if (node) node.inert = frozen || !!incoming; }}>
        <Toolbar video={video} act={act} stats={stats} zoom={zoom} setZoom={setZoom} fullscreen={screen.full}
          config={session.config} busy={ws.busy} rotate={rotate} />
      </div>
      <div className={styles.stage}>
        <div className={styles.area} ref={video.area} data-zoom={!!zoom}>
          <div className={styles.frame} style={size}>
            <div className={styles.viewport} data-resizing={!!draft} style={bounds}>
              <canvas ref={video.canvas} tabIndex={ready && !frozen && !incoming ? 0 : -1} aria-label={session.app.name}
                data-ready={ready} style={{ visibility: ready ? 'visible' : 'hidden' }} />
              {ready && <ResizeHandles resolution={session.config} disabled={ws.busy || frozen || !!incoming}
                preview={draft} setPreview={setDraft}
                apply={next => ws.open(target, { ...session.config, ...next, fit: false })} />}
            </div>
          </div>
        </div>
        {draft && <output className={styles.dimensions} aria-label={label('resolution')}>
          {draft.width} × {draft.height}
        </output>}
        <textarea className={styles.ime} ref={video.ime} tabIndex={-1} spellCheck={false} autoComplete="off"
          data-computer={!!session.config.computerInput} aria-label={label('tabInput', { app: session.app.name })} />
        {video.inputNotice && <div className={styles.notice} role="status">
          {video.inputNotice === 'editUnconfirmed' ? <>
            <strong>{label('tabInput', { app: session.app.name })}</strong>
            <span>{t('client.codexStatus.unknown')}</span>
          </> : label(video.inputNotice)}
        </div>}
        {frozen && <div className={styles.notice} role="status">{label('moving', { app: session.app.name })}</div>}
        {still && <DragPreview image={still} name={session.app.name} />}
        {!ready && !frozen && !still && <div className={styles.overlay} role="status">
          {video.error && !recovering ? <>
            <Maximize2 size={26} /><span>{label(video.error)}</span>
            <Button icon={<RefreshCw size="1em" />} onClick={retry}>
              {label(session.connected ? 'retry' : 'restart')}
            </Button>
          </> : <><Spin />{recovering ? label('start', { app: session.app.name }) : label('waiting')}</>}
        </div>}
        {ready && stats && video.metrics && <div className={styles.stats}>
          <strong>{label('displayId', { id: session.displayId })}</strong>
          <span>{label('statsLine', { ...video.metrics })}</span>
        </div>}
        {captureError && <button type="button" className={styles.notice}
          onClick={() => setCaptureError(false)}>{label('captureFailed')}</button>}
      </div>
    </ConfigProvider>
    {mappingScope === ws.scope && video.canvas.current && <KeymapDialog app={session.app} canvas={video.canvas.current}
      keymap={video.keymap} close={() => setMappingScope(undefined)} />}
  </div>;
}
