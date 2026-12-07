import { useRef, type PointerEvent } from 'react';
import type { DesktopPointer } from '../input';
import type { DesktopViewport } from '../geometry';
import type { DesktopInput } from '../protocol';
import type { useTrackpad } from './useTrackpad';
import type { useDesktopClipboard } from './useDesktopClipboard';
import { useDesktopMouse } from './useDesktopMouse';
import { useDesktopKeyboard } from './useDesktopKeyboard';
import { t } from '../../localization/browserClient';

interface Props {
  hostWindow?: Window; pointer: DesktopPointer; viewport: DesktopViewport; input: (input: DesktopInput) => void;
  trackpad: ReturnType<typeof useTrackpad>; hardware: boolean; active: boolean;
  clipboard: ReturnType<typeof useDesktopClipboard>; wheel: (delta: number) => void;
}
export function DesktopInputSurface({ pointer, viewport, input, trackpad, hardware, active, clipboard, wheel, hostWindow }: Props) {
  const capture = useRef<HTMLTextAreaElement>(null);
  const mouse = useDesktopMouse({ hostWindow, pointer, viewport, input, focus: () => capture.current?.focus({ preventScroll: true }) });
  const keyboard = useDesktopKeyboard({ hostWindow, active, input, copy: clipboard.copy, paste: clipboard.paste,
    pasteShortcut: clipboard.pasteShortcut });
  const route = (name: keyof typeof trackpad) => (event: PointerEvent<HTMLDivElement>) => {
    if (!active) return;
    if (hardware && event.pointerType === 'mouse') mouse[name](event);
    else trackpad[name](event);
  };
  return <>
    <div className="rd-touch" onPointerDown={route('onPointerDown')} onPointerMove={route('onPointerMove')}
      onPointerUp={route('onPointerUp')} onPointerCancel={route('onPointerCancel')}
      onLostPointerCapture={route('onLostPointerCapture')}
      onWheel={event => { if (!active) return;
        if (hardware) mouse.onWheel(event); else wheel(event.deltaY > 0 ? -120 : 120); }}
      aria-label={t("client.remoteDesktop.remoteDesktopTouchpad")} />
    {/* A read-only PC target disables local IME while retaining physical keys and trusted paste events. */}
    <textarea ref={capture} className="rd-key-capture" tabIndex={-1} inputMode="none" readOnly={hardware} spellCheck={false}
      autoCapitalize="off" autoComplete="off" aria-label={t("client.remoteDesktop.remoteDesktopKeyboardInput")} {...keyboard.handlers} />
  </>;
}
