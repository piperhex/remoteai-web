import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { theme } from 'antd';
import { Sparkles } from 'lucide-react';
import { DEFAULT_FONT_SIZE, useGlobalFontSize } from '../../appearance/fontSize';
import { launcherBounds, type Launcher } from './launcher';
import { useLauncherDrag } from './useLauncherDrag';
import { arrowDelta } from './useWindowFrame';
import styles from './AgentWindow.module.less';

const empty = { width: 0, height: 0 };

function useLauncherArea(mobile: boolean, editor: boolean) {
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [area, setArea] = useState({ ...empty, left: 0, top: 0, button: empty });
  useLayoutEffect(() => {
    const layer = host.current!, control = button.current!;
    const viewport = window.visualViewport;
    const page = mobile ? document.querySelector('.library-page.notes-mobile:not([hidden])') : null;
    // The list ends above the privacy notice, whose height depends on the language and text size.
    const content = editor ? page : page?.querySelector('.notes-library .notes-rows');
    const measure = () => {
      const rect = layer.getBoundingClientRect();
      const left = Math.max(rect.left, viewport?.offsetLeft ?? 0);
      const top = Math.max(rect.top, viewport?.offsetTop ?? 0);
      const right = Math.min(rect.right, viewport ? viewport.offsetLeft + viewport.width : rect.right);
      const bottom = Math.min(rect.bottom, viewport ? viewport.offsetTop + viewport.height : rect.bottom,
        content?.getBoundingClientRect().bottom ?? rect.bottom);
      setArea({ left: left - rect.left, top: top - rect.top,
        width: Math.max(0, right - left), height: Math.max(0, bottom - top),
        button: control.getBoundingClientRect() });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    observer.observe(control);
    if (content) observer.observe(content);
    viewport?.addEventListener('resize', measure);
    viewport?.addEventListener('scroll', measure);
    measure();
    return () => {
      observer.disconnect();
      viewport?.removeEventListener('resize', measure);
      viewport?.removeEventListener('scroll', measure);
    };
  }, [mobile, editor]);
  return { host, button, area };
}

const point = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY });

interface Props { launcher: Launcher; mobile: boolean; title: string; show(): void }

export function AgentLauncher({ launcher, mobile, title, show }: Props) {
  const { token } = theme.useToken();
  const scale = useGlobalFontSize() / DEFAULT_FONT_SIZE;
  const { host, button, area } = useLauncherArea(mobile, !!launcher.editor);
  const bounds = launcherBounds({ ...area, mobile, scale }, area.button, launcher.editor);
  const drag = useLauncherDrag(launcher, bounds);
  const pointer = useRef<number>();
  const finish = (event: PointerEvent) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = undefined;
    const released = event.type === 'pointerup';
    const moved = drag.finish(released ? point(event) : undefined);
    // Browsers can omit the synthetic click on a tap immediately following a touch drag.
    if (released && !moved) show();
  };
  return <div ref={host} className={styles.launcherArea}>
    <button type="button" ref={button} className={styles.launcher} data-editor={launcher.editor}
      aria-haspopup="dialog" style={{ background: token.colorPrimary, color: token.colorTextLightSolid,
        left: area.left + drag.position.x, top: area.top + drag.position.y }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary || pointer.current !== undefined) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        drag.start(point(event));
      }}
      onPointerMove={event => { if (pointer.current === event.pointerId) drag.move(point(event)); }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      onClick={event => { if (event.detail === 0) show(); }}
      onKeyDown={event => {
        const delta = arrowDelta(event);
        if (delta) drag.nudge(delta);
      }}>
      <Sparkles size={18} aria-hidden />{title}
    </button>
  </div>;
}
