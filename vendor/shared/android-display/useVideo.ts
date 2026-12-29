import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { bindCanvas, InputQueue } from './input';
import { DEFAULT_KEYMAP, loadKeymap, saveKeymap, type Keymap } from './keymap';
import type { InputNotice } from './ime';
import { adaptiveSize, problem, recall, save } from './model';
import { VideoView, type Metrics } from './media';
import type { AndroidClient, Binding, Session, Size } from './protocol';
import type { Port } from './windows/types';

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
  resizing: boolean;
  resizeToFit: (id: string, size: Size) => Promise<void>;
  volumeKey: string;
  keymapKey: string;
  frozen: boolean;
  multiple: boolean;
  ticket?: string;
  port?: Port;
}

function useAdaptiveSize(resize: VideoOptions['resizeToFit'], session: Session, space: Size,
  { active, generation }: { active: boolean; generation: number }) {
  const [density, setDensity] = useState(window.devicePixelRatio || 1);
  useEffect(() => {
    const media = window.matchMedia('(resolution: ' + density + 'dppx)');
    const changed = () => setDensity(window.devicePixelRatio || 1);
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, [density]);
  const { id, config } = session;
  const landscape = config.width > config.height;
  const [error, setError] = useState<ReturnType<typeof problem>>();
  useEffect(() => {
    setError(undefined);
    if (!active || !config.fit || !space.width || !space.height) return;
    const next = adaptiveSize(landscape, space, density);
    if (next.width === config.width && next.height === config.height) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void resize(id, next)
        .catch(reason => { if (current) setError(problem(reason)); });
    }, 280);
    return () => { current = false; window.clearTimeout(timer); };
  }, [resize, id, active, generation, density, landscape, config.fit,
    config.width, config.height, space.width, space.height]);
  return error;
}

function storedVolume(key: string) {
  const value = Number(recall(key));
  return { key, level: value > 0 && value <= 1 ? value : 0.8, muted: recall(key + '/muted') === '1' };
}

export function useSessionVolume(key: string) {
  const [state, update] = useState(() => storedVolume(key));
  // Signing in changes preferences in the detached player without replacing its decoder.
  if (state.key !== key) update(storedVolume(key));
  const { muted, level } = state;
  const setVolume = (next: number) => {
    update({ key, level: next || level, muted: !next });
    if (next > 0) save(key, String(next));
    save(key + '/muted', next ? '0' : '1');
  };
  return { volume: muted ? 0 : level, setVolume, toggleMute: () => setVolume(muted ? level : 0) };
}

function watchFocus(notify: () => void) {
  window.addEventListener('focus', notify);
  window.addEventListener('blur', notify);
  return () => {
    window.removeEventListener('focus', notify);
    window.removeEventListener('blur', notify);
  };
}

/** Changing foreground windows must not change the user's saved volume or video lease. */
export function usePlaybackVolume(level: number, multiple: boolean) {
  const focused = useSyncExternalStore(watchFocus, () => document.hasFocus());
  return multiple && !focused ? 0 : level;
}

function useKeymap(key: string) {
  const current = useRef(DEFAULT_KEYMAP);
  useLayoutEffect(() => { current.current = loadKeymap(key); }, [key]);
  // Editing mappings must not rebind the canvas or reset the host's input sequence.
  const apply = (value: Keymap) => {
    if (!saveKeymap(key, value)) return false;
    current.current = value;
    return true;
  };
  return { read: () => current.current, apply };
}

export function useVideo(client: AndroidClient, session: Session, options: VideoOptions) {
  const { area, space } = useSpace();
  const keymap = useKeymap(options.keymapKey);
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<VideoView>();
  const controls = useRef<InputQueue>();
  const [size, setSize] = useState<Size>();
  const [metrics, setMetrics] = useState<Metrics>();
  const [error, setError] = useState<ReturnType<typeof problem>>();
  const [generation, setGeneration] = useState(0);
  const { volume, setVolume, toggleMute } = useSessionVolume(options.volumeKey);
  const [noAudio, setNoAudio] = useState(!session.app.audio);
  const active = session.connected && options.visible;
  const { frozen, ticket, port } = options;
  const audible = usePlaybackVolume(ticket || frozen ? 0 : volume, options.multiple);
  const [binding, setBinding] = useState<Binding>();
  const ime = useRef<HTMLTextAreaElement>(null);
  const [inputNotice, setInputNotice] = useState<InputNotice>();
  const waiting = useRef(!!ticket);
  const paused = useRef(false);
  const canControl = active && !ticket && !frozen && !error && !!size;
  const resizeError = useAdaptiveSize(options.resizeToFit, session, space,
    { active: canControl && !options.resizing, generation });

  useEffect(() => {
    if (!inputNotice) return;
    const dismiss = window.setTimeout(() => setInputNotice(undefined), 5000);
    return () => window.clearTimeout(dismiss);
  }, [inputNotice]);

  useLayoutEffect(() => {
    if (frozen) {
      player.current?.suspend();
      setBinding(undefined);
      paused.current = true;
    } else if (paused.current) {
      // A rollback invalidates both old tokens. Reacquire instead of reviving the old queue.
      paused.current = false;
      setGeneration(value => value + 1);
    }
  }, [frozen]);

  useEffect(() => {
    if (!active || !canvas.current) return;
    const node = canvas.current;
    let disposed = false;
    setError(undefined);
    setSize(undefined);
    setBinding(undefined);
    setMetrics(undefined);
    setNoAudio(!session.app.audio);
    const fail = (reason: unknown) => {
      if (disposed || paused.current) return;
      setError(problem(reason));
      setBinding(undefined);
      setSize(undefined);
      player.current?.stop();
    };
    queueMicrotask(() => {
      if (disposed || paused.current) return;
      try {
        const view = new VideoView({ canvas: node, client, session, volume: audible,
          ready: setSize, stats: setMetrics, error: fail, audioOff: () => setNoAudio(true), bound: setBinding });
        player.current = view;
        void view.start();
      } catch (reason) { fail(reason); }
    });
    return () => {
      disposed = true;
      player.current?.stop();
      player.current = undefined;
    };
    // Polls, ownership confirmation and live resizes must keep the prepared decoder.
  }, [active, client, session.id, generation]);

  useEffect(() => {
    if (!ticket || !port) return;
    waiting.current = true;
    if (error || !active) {
      void port.act({ kind: 'cancel', token: ticket, failed: true }).catch(() => undefined);
      return;
    }
    if (!size || !binding) return;
    // The first draw happened before ready(). Wait for a browser paint before committing.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        void port.act({ kind: 'frame', token: ticket, binding: binding.binding })
          .catch(() => setError('disconnected'));
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [port, ticket, binding, size, active, error]);

  useLayoutEffect(() => {
    const node = canvas.current;
    if (!canControl || !node || !binding) return;
    const queue = new InputQueue(client, binding, reason => {
      if (!paused.current) { setError(problem(reason)); player.current?.stop(); }
    }, setInputNotice);
    controls.current = queue;
    const unbind = bindCanvas(node, queue, ime.current, {
      keymap: keymap.read,
      computer: session.config.computerInput, pinch: !!session.supportsPinch, dpi: session.config.dpi,
    });
    if (waiting.current) {
      waiting.current = false;
      (ime.current ?? node).focus({ preventScroll: true });
    }
    return () => { unbind(); controls.current = undefined; };
  }, [canControl, client, binding, session.config.computerInput, session.config.dpi, session.supportsPinch]);

  useLayoutEffect(() => { player.current?.setVolume(audible); }, [audible]);

  return { area, canvas, ime, space, size: active ? size : undefined, metrics, volume, setVolume, toggleMute, noAudio,
    inputNotice: canControl ? inputNotice : undefined, keymap,
    back: () => controls.current?.back(), retry: () => setGeneration(value => value + 1),
    error: session.connected ? error ?? resizeError : 'disconnected' as const };
}

export type Video = ReturnType<typeof useVideo>;
