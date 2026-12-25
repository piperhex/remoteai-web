import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { bindCanvas, InputQueue } from './input';
import { adaptiveSize, problem, recall, save } from './model';
import { VideoView, type Metrics } from './media';
import type { AndroidClient, Session, Size } from './protocol';

function useSpace() {
  const area = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!area.current) return;
    const observer = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setSpace({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(area.current);
    return () => observer.disconnect();
  }, []);
  return { area, space };
}

interface VideoOptions {
  visible: boolean;
  volumeKey: string;
  resized: (session: Session) => void;
}

function useAdaptiveSize(client: AndroidClient, session: Session, space: Size,
  { active, generation, resized }: Pick<VideoOptions, 'resized'> & { active: boolean; generation: number }) {
  const { id, config } = session;
  const landscape = config.width > config.height;
  const [error, setError] = useState<ReturnType<typeof problem>>();
  useEffect(() => {
    setError(undefined);
    if (!active || !config.fit || !space.width || !space.height) return;
    const next = adaptiveSize(landscape, space, window.devicePixelRatio || 1);
    if (next.width === config.width && next.height === config.height) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void client.call({ action: 'resize', id, fit: true, ...next })
        .then(tab => { if (current) resized(tab); })
        .catch(reason => { if (current) setError(problem(reason)); });
    }, 280);
    return () => { current = false; window.clearTimeout(timer); };
  }, [client, id, active, generation, resized, landscape, config.fit,
    config.width, config.height, space.width, space.height]);
  return error;
}

function useVolume(key: string) {
  const [level, setLevel] = useState(() => {
    const value = Number(recall(key));
    return value > 0 && value <= 1 ? value : 0.8;
  });
  const [muted, setMuted] = useState(() => recall(key + '/muted') === '1');
  const setVolume = (next: number) => {
    if (next > 0) {
      setLevel(next);
      save(key, String(next));
    }
    setMuted(!next);
    save(key + '/muted', next ? '0' : '1');
  };
  return { volume: muted ? 0 : level, setVolume, toggleMute: () => setVolume(muted ? level : 0) };
}

export function useVideo(client: AndroidClient, session: Session, options: VideoOptions) {
  const { area, space } = useSpace();
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<VideoView>();
  const controls = useRef<InputQueue>();
  const [size, setSize] = useState<Size>();
  const [metrics, setMetrics] = useState<Metrics>();
  const [error, setError] = useState<ReturnType<typeof problem>>();
  const [generation, setGeneration] = useState(0);
  const { volume, setVolume, toggleMute } = useVolume(options.volumeKey);
  const [noAudio, setNoAudio] = useState(!session.app.audio);
  const active = session.connected && options.visible;
  const resizeError = useAdaptiveSize(client, session, space, { active, generation, resized: options.resized });

  useEffect(() => {
    if (!active || !canvas.current) return;
    const node = canvas.current;
    let unbind: (() => void) | undefined;
    let disposed = false;
    setError(undefined);
    setSize(undefined);
    setMetrics(undefined);
    setNoAudio(!session.app.audio);
    const fail = (reason: unknown) => {
      if (disposed) return;
      setError(problem(reason));
      setSize(undefined);
      controls.current = undefined;
      unbind?.();
      player.current?.stop();
    };
    // Defer acquisition through StrictMode's probe so a discarded mount cannot steal the active binding.
    queueMicrotask(() => {
      if (disposed) return;
      try {
        const view = new VideoView({ canvas: node, client, session, volume, ready: setSize, stats: setMetrics,
          error: fail, audioOff: () => setNoAudio(true), bound: target => {
            controls.current = new InputQueue(client, target, fail);
            unbind = bindCanvas(node, controls.current);
          } });
        player.current = view;
        void view.start();
      } catch (reason) { fail(reason); }
    });
    return () => {
      disposed = true;
      unbind?.();
      controls.current = undefined;
      player.current?.stop();
      player.current = undefined;
    };
    // Polls and in-place display resizes return new snapshots of the same running session.
  }, [active, client, session.id, generation]);

  useEffect(() => { player.current?.setVolume(volume); }, [volume]);

  return { area, canvas, space, size: active ? size : undefined, metrics, volume, setVolume, toggleMute, noAudio,
    back: () => controls.current?.back(), retry: () => setGeneration(value => value + 1),
    error: session.connected ? error ?? resizeError : 'disconnected' as const };
}

export type Video = ReturnType<typeof useVideo>;
