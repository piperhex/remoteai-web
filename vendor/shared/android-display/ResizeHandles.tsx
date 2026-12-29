import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { label } from './model';
import type { Size } from './protocol';
import { DIMENSION, maximumSide, resized, type Edge } from './resolution';
import styles from './resize.module.less';

interface Props {
  resolution: Size;
  disabled: boolean;
  preview?: Size;
  setPreview: (size?: Size) => void;
  apply: (size: Size) => void;
}

interface Drag {
  edge: Edge;
  target: HTMLDivElement;
  pointerId: number;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

function destination(start: Drag, event: PointerEvent, size: Size) {
  const dx = (event.clientX - start.x) * start.scaleX;
  const dy = (event.clientY - start.y) * start.scaleY;
  return resized(size, start.edge, dx, dy);
}

function useDrag({ resolution, disabled, setPreview }: Props) {
  const start = useRef<Drag>();
  const cancel = useCallback(() => {
    const drag = start.current;
    if (!drag) return;
    start.current = undefined;
    if (drag.target.hasPointerCapture(drag.pointerId)) drag.target.releasePointerCapture(drag.pointerId);
    if (drag.edge === 'corner') drag.target.blur();
    setPreview(undefined);
  }, [setPreview]);

  useLayoutEffect(() => {
    if (disabled) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (!start.current || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [disabled, resolution.width, resolution.height, cancel]);

  const begin = (edge: Edge, event: PointerEvent<HTMLDivElement>) => {
    if (disabled || start.current || event.button !== 0 || !event.isPrimary) return;
    const target = event.currentTarget;
    const box = target.parentElement?.getBoundingClientRect();
    if (!box?.width || !box.height) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.setPointerCapture(event.pointerId);
    start.current = { edge, target, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      scaleX: resolution.width / box.width, scaleY: resolution.height / box.height };
    setPreview({ width: resolution.width, height: resolution.height });
  };
  return { start, begin, cancel };
}

export function ResizeHandles(props: Props) {
  const { disabled, resolution, preview, setPreview, apply } = props;
  const { start, begin, cancel } = useDrag(props);
  const commit = (next: Size) => {
    if (!disabled && (next.width !== resolution.width || next.height !== resolution.height)) apply(next);
  };
  const move = (event: PointerEvent) => {
    const drag = start.current;
    if (drag?.pointerId !== event.pointerId) return;
    const next = destination(drag, event, resolution);
    if (event.type === 'pointerup') {
      cancel();
      commit(next);
    } else setPreview(next);
  };
  const abort = (event: PointerEvent) => {
    if (start.current?.pointerId === event.pointerId) cancel();
  };
  const key = (edge: Edge, event: KeyboardEvent) => {
    if (disabled || start.current) return;
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!(edge === 'right' ? dx : dy)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) commit(resized(resolution, edge, dx * DIMENSION.step, dy * DIMENSION.step));
  };
  const handle = (edge: Edge) => ({
    'data-resize': edge,
    'data-active': start.current?.edge === edge,
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => begin(edge, event),
    onPointerMove: move, onPointerUp: move, onPointerCancel: abort, onLostPointerCapture: abort,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  });
  const axis = (edge: 'right' | 'bottom') => {
    const vertical = edge === 'right';
    const side = vertical ? 'width' : 'height';
    const size = preview ?? resolution;
    return <div {...handle(edge)} role="separator" tabIndex={disabled ? -1 : 0} aria-disabled={disabled}
      aria-label={label(side)} aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuemin={DIMENSION.min} aria-valuemax={maximumSide(vertical ? size.height : size.width)}
      aria-valuenow={size[side]} onKeyDown={event => key(edge, event)} />;
  };
  return <div className={styles.box} data-dragging={!!preview} data-disabled={disabled}>
    {axis('right')}
    {axis('bottom')}
    <div {...handle('corner')} tabIndex={-1} title={label('manual')} />
  </div>;
}
