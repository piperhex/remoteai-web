import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { theme } from 'antd';
import { FolderClosed, MessageCircle, Pin, PinOff, Settings } from 'lucide-react';
import type { MessageTranslator } from '../localization/messages';
import { projectLocation } from '../remote-chat/projectComputer';
import { projectDisplayPath } from './projectPaths';
import styles from './ProjectHoverCard.module.less';

const SHOW_DELAY = 320;
const LEAVE_DELAY = 260;
const GAP = 8;

export function useProjectHover(disabled: boolean) {
  const [anchor, setAnchor] = useState<HTMLElement>();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const cancel = useCallback(() => clearTimeout(timer.current), []);
  const close = useCallback(() => { cancel(); setAnchor(undefined); }, [cancel]);
  useEffect(() => cancel, [cancel]);
  useEffect(() => { if (disabled) close(); }, [disabled, close]);

  const leave = useCallback(() => {
    cancel();
    if (anchor) timer.current = setTimeout(close, LEAVE_DELAY);
  }, [anchor, cancel, close]);
  const enter = (event: PointerEvent<HTMLElement>) => {
    if (disabled || event.pointerType !== 'mouse' || event.buttons) return;
    cancel();
    const target = event.currentTarget;
    if (anchor === target) return;
    timer.current = setTimeout(() => {
      if (target.isConnected && target.matches(':hover')) setAnchor(target);
    }, SHOW_DELAY);
  };
  return { anchor, close, cancel, leave,
    trigger: { onPointerEnter: enter, onMouseLeave: leave, onPointerDownCapture: close } };
}

/** Anchor to the sidebar edge, including when a project is nested in a custom group. */
function alignCard(card: HTMLElement, anchor: HTMLElement) {
  const bounds = anchor.getBoundingClientRect();
  const edge = (anchor.closest('aside') ?? anchor).getBoundingClientRect().right + GAP;
  const available = window.innerWidth - edge - GAP;
  card.style.maxWidth = available >= 240 ? `${Math.min(400, available)}px` : '';
  const left = Math.min(edge, window.innerWidth - card.offsetWidth - GAP);
  const top = Math.min(bounds.top, window.innerHeight - card.offsetHeight - GAP);
  card.style.left = Math.max(GAP, left) + 'px';
  card.style.top = Math.max(GAP, top) + 'px';
}

interface Props {
  anchor: HTMLElement;
  label: string;
  path: string;
  chatCount: number;
  pinned: boolean;
  pinDisabled?: boolean;
  editDisabled: boolean;
  onPin: () => void;
  onEdit: () => void;
  keepOpen: () => void;
  leave: () => void;
  close: () => void;
  translate: MessageTranslator;
}

export function ProjectHoverCard({ anchor, label, path, chatCount, pinned, onPin, onEdit,
  pinDisabled, editDisabled, translate: t, keepOpen, leave, close }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { token } = theme.useToken();
  useLayoutEffect(() => {
    const card = ref.current!;
    const align = () => alignCard(card, anchor);
    align();
    const observer = new ResizeObserver(align);
    observer.observe(card);
    observer.observe(anchor);
    // Give slow diagonal movement across the menu and new-chat buttons time to reach the card.
    const approach = (event: MouseEvent) => {
      if (event.movementX <= 0 || !(event.target instanceof Node) || anchor.contains(event.target)
        || card.contains(event.target)) return;
      const bounds = card.getBoundingClientRect();
      if (event.clientX < bounds.left && event.clientY >= bounds.top && event.clientY <= bounds.bottom) leave();
    };
    const dismissOutside = (event: Event) => {
      if (!(event.target instanceof Node) || !card.contains(event.target)) close();
    };
    // A streaming conversation or the composer may scroll independently of the project list.
    const onScroll = ({ target }: Event) => {
      if (target === document || (target instanceof Element && target.contains(anchor))) close();
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousemove', approach);
    window.addEventListener('pointerdown', dismissOutside, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      observer.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousemove', approach);
      window.removeEventListener('pointerdown', dismissOutside, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [anchor, close, leave]);
  const PinIcon = pinned ? PinOff : Pin;
  const pinLabel = t(pinned ? 'client.conversation.unpin' : 'client.conversation.pin');
  const displayPath = projectLocation(path)?.cwd ?? projectDisplayPath(path);
  return createPortal(<div ref={ref} role="group" aria-label={label} className={styles.card}
    onMouseEnter={keepOpen} onMouseLeave={leave} onFocus={keepOpen}
    style={{ color: token.colorText, background: token.colorBgElevated, borderColor: token.colorBorderSecondary,
      fontFamily: token.fontFamily, fontSize: token.fontSize, lineHeight: token.lineHeight,
      boxShadow: token.boxShadowSecondary, zIndex: token.zIndexPopupBase,
      '--project-muted': token.colorTextSecondary, '--project-hover': token.colorFillTertiary,
      '--project-divider': token.colorSplit, '--project-focus': token.colorPrimary } as CSSProperties}>
    <div className={styles.heading}>
      <FolderClosed aria-hidden="true" /><strong>{label}</strong>
      <button type="button" aria-label={pinLabel} title={pinLabel} disabled={pinDisabled} aria-pressed={pinned}
        onClick={() => { close(); onPin(); }}><PinIcon aria-hidden="true" /></button>
    </div>
    <div className={styles.count}><MessageCircle aria-hidden="true" />
      <span>{t('client.projectActions.chatCount', { count: chatCount })}</span>
    </div>
    <div className={styles.divider} />
    <div className={styles.path}><FolderClosed aria-hidden="true" /><span>{displayPath}</span></div>
    <div className={styles.divider} />
    <button type="button" className={styles.edit} disabled={editDisabled} onClick={onEdit}>
      <Settings aria-hidden="true" /><span>{t('client.projectActions.edit')}</span>
    </button>
  </div>, document.body);
}
