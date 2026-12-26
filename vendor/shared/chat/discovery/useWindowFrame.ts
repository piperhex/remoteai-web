import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useDocumentFrame, type AgentDocument } from './agentContext';
import { changeFrame, type Frame, type Handle } from './windowBounds';

function viewport() {
  const area = window.visualViewport;
  return { width: Math.floor(area?.width ?? window.innerWidth), height: Math.floor(area?.height ?? window.innerHeight),
    top: area?.offsetTop ?? 0, left: area?.offsetLeft ?? 0 };
}

export function useWindowFrame(open: boolean, target?: AgentDocument) {
  const [size, setSize] = useState(viewport);
  const { frame, save } = useDocumentFrame(size, target);
  const drag = useRef<{ frame: Frame; id: number; x: number; y: number }>();
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => setSize(viewport());
    update();
    const area = window.visualViewport;
    area?.addEventListener('resize', update);
    area?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      drag.current = undefined;
      area?.removeEventListener('resize', update);
      area?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [open, target?.module]);
  const bind = (handle: Handle) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || !event.isPrimary) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { frame, id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = drag.current;
      if (!start || event.pointerId !== start.id) return;
      save(changeFrame(size, start.frame, handle, { dx: event.clientX - start.x, dy: event.clientY - start.y }));
    },
    onLostPointerCapture() { drag.current = undefined; },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
      if (!dx && !dy) return;
      event.preventDefault();
      event.stopPropagation();
      const step = event.shiftKey ? 32 : 8;
      save(changeFrame(size, frame, handle, { dx: step * dx, dy: step * dy }));
    },
  });
  return { bind, style: { ...frame, top: frame.top + size.top, left: frame.left + size.left } };
}
