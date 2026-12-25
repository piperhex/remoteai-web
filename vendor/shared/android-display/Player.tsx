import { useEffect, useRef, useState } from 'react';
import { Button, ConfigProvider, Spin } from 'antd';
import { Maximize2, RefreshCw } from 'lucide-react';
import { saveLoungeImage } from '../lounge/saveImage';
import { label, oriented, scaledSize } from './model';
import type { AndroidClient, Session } from './protocol';
import { Toolbar, type Action } from './Toolbar';
import { useVideo } from './useVideo';
import type { Target, Workspace } from './useWorkspace';
import styles from './workspace.module.less';

interface Props {
  client: AndroidClient;
  session: Session;
  workspace: Workspace;
  settings: (target: Target) => void;
}

function useFullscreen() {
  const panel = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const leave = () => {
    if (document.fullscreenElement === panel.current && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setFull(false);
  };
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === panel.current);
    const escape = (event: KeyboardEvent) => {
      if (full && event.key === 'Escape') {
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
  }, [full]);
  const toggle = () => {
    if (full) return leave();
    // WebViews may deny browser full screen. The in-page fallback still expands the selected panel.
    setFull(true);
    if (panel.current?.requestFullscreen) void panel.current.requestFullscreen().catch(() => undefined);
  };
  return { panel, full, toggle, leave };
}

export function Player({ client, session, workspace: ws, settings }: Props) {
  const [zoom, setZoom] = useState(0);
  const [stats, setStats] = useState(false);
  const [captureError, setCaptureError] = useState(false);
  const screen = useFullscreen();
  const video = useVideo(client, session, { visible: ws.visible, resized: ws.resized,
    volumeKey: [ws.scope, session.serial, 'volume', session.app.package].join('/') });
  const target = { app: session.app, serial: session.serial, session };
  const size = scaledSize(video.size ?? session.config, video.space, zoom);
  const restart = () => ws.open(target, undefined, true);
  const act = (action: Action) => {
    if (action === 'stats') return setStats(!stats);
    if (action === 'fullscreen') return screen.toggle();
    if (action === 'restart') return restart();
    if (action === 'settings') { screen.leave(); return settings(target); }
    if (action === 'rotate') {
      const { width, height } = session.config;
      return ws.open(target, oriented(session.config, width <= height));
    }
    if (action === 'capture' && video.canvas.current) {
      setCaptureError(false);
      const image = video.canvas.current.toDataURL('image/png');
      void saveLoungeImage(image).catch(() => setCaptureError(true));
    }
  };
  const ready = !!video.size && !video.error;
  const retry = session.connected ? video.retry : restart;
  return <div className={styles.player} ref={screen.panel} data-full={screen.full}>
    <ConfigProvider getPopupContainer={() => screen.panel.current ?? document.body}>
      <Toolbar video={video} act={act} stats={stats} zoom={zoom} setZoom={setZoom} fullscreen={screen.full} />
      <div className={styles.stage}>
        <div className={styles.area} ref={video.area} data-zoom={!!zoom}>
          <canvas ref={video.canvas} tabIndex={ready ? 0 : -1} aria-label={session.app.name}
            data-ready={ready} style={{ ...size, visibility: ready ? 'visible' : 'hidden' }} />
        </div>
        {!ready && <div className={styles.overlay} role="status">
          {video.error ? <>
            <Maximize2 size={26} /><span>{label(video.error)}</span>
            <Button icon={<RefreshCw size="1em" />} onClick={retry}>
              {label(session.connected ? 'retry' : 'restart')}
            </Button>
          </> : <><Spin />{label('waiting')}</>}
        </div>}
        {ready && stats && video.metrics && <div className={styles.stats}>
          <strong>{label('displayId', { id: session.displayId })}</strong>
          <span>{label('statsLine', { ...video.metrics })}</span>
        </div>}
        {captureError && <button type="button" className={styles.notice}
          onClick={() => setCaptureError(false)}>{label('captureFailed')}</button>}
      </div>
    </ConfigProvider>
  </div>;
}
