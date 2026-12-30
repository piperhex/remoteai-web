import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useDocumentFrame, type AgentDocument } from './agentContext';
import { changeFrame, type Frame, type Handle } from './windowBounds';

function viewport(editor?: Element | null) {
  const area = window.visualViewport;
  return { width: Math.floor(area?.width ?? window.innerWidth), height: Math.floor(area?.height ?? window.innerHeight),
    top: area?.offsetTop ?? 0, left: area?.offsetLeft ?? 0,
    editorLeft: editor ? Math.floor(editor.getBoundingClientRect().left - (area?.offsetLeft ?? 0)) : undefined };
}

/** Fullscreen and collapsed file lists change how much space is left beside the editor. */
function officeEditor(module: AgentDocument['module']) {
  if (module === 'workbooks') return document.querySelector('.workbook-page:not([hidden]) .workbook-space');
  if (module === 'presentations') return document.querySelector('.presentations-page:not([hidden]) .presentation-page');
}

export function arrowDelta(event: KeyboardEvent<HTMLElement>) {
  const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
  const y = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
  if (!x && !y) return;
  event.preventDefault();
  event.stopPropagation();
  const step = event.shiftKey ? 32 : 8;
  return { x: step * x, y: step * y };
}

export function useWindowFrame(open: boolean, target?: AgentDocument) {
  const [size, setSize] = useState(() => viewport());
  const { frame, save } = useDocumentFrame(size, target);
  const drag = useRef<{ frame: Frame; id: number; x: number; y: number }>();
  useLayoutEffect(() => {
    if (!open) return;
    const editor = target?.id ? officeEditor(target.module) : undefined;
    const update = () => setSize(viewport(editor));
    update();
    const observer = editor ? new ResizeObserver(update) : undefined;
    if (editor) observer?.observe(editor);
    const area = window.visualViewport;
    area?.addEventListener('resize', update);
    area?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      drag.current = undefined;
      observer?.disconnect();
      area?.removeEventListener('resize', update);
      area?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [open, target?.module, target?.id]);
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
      const delta = arrowDelta(event);
      if (delta) save(changeFrame(size, frame, handle, { dx: delta.x, dy: delta.y }));
    },
  });
  return { bind, style: { ...frame, top: frame.top + size.top, left: frame.left + size.left } };
}
