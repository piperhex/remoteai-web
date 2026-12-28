import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { DEFAULT_FONT_SIZE, useGuiFontSize } from '../appearance/fontSize';

const COMPACT_WIDTH = 640;
// Allow room for the project, branch, tools and host names as conversation text grows.
const INLINE_LABELS_EM = 24;

export function useProjectBarOverflow({ active, scope, bar }: {
  active: boolean; scope: string; bar: RefObject<HTMLDivElement>;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [content] = useState(() => document.createElement('div'));
  const [inlineTarget, setInlineTarget] = useState<HTMLDivElement | null>(null);
  const [popupTarget, setPopupTarget] = useState<HTMLDivElement | null>(null);
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const expanded = compact && active && open;
  const compactWidth = COMPACT_WIDTH + INLINE_LABELS_EM * Math.max(0, useGuiFontSize() - DEFAULT_FONT_SIZE);

  useLayoutEffect(() => {
    const element = bar.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width <= compactWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [bar, compactWidth]);
  useLayoutEffect(() => {
    // Moving the portal's host preserves Git dialogs, fetched status and in-flight operations.
    const target = expanded && popupTarget ? popupTarget : inlineTarget;
    target?.appendChild(content);
  }, [content, expanded, inlineTarget, popupTarget]);
  useEffect(() => { setOpen(false); }, [active, scope, compact]);
  useEffect(() => {
    if (!expanded) return;
    // Keyboard focus can return to the message field without an outside click.
    const dock = (bar.current?.closest('.gui-remote-project') ?? bar.current)?.parentElement;
    const closeOnEdit = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLElement && !content.contains(field)
        && field.matches('textarea, [contenteditable="true"]')) setOpen(false);
    };
    dock?.addEventListener('focusin', closeOnEdit);
    return () => dock?.removeEventListener('focusin', closeOnEdit);
  }, [expanded, bar, content]);

  const close = () => { setOpen(false); trigger.current?.focus(); };
  return { trigger, content, setInlineTarget, setPopupTarget, compact, expanded, setOpen, close };
}
