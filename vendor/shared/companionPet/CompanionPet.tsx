import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { petActivity } from './activity';
import { PetPortrait } from './PetPortrait';
import { PetStatusBubble } from './PetStatusBubble';
import { PetUsageDetails, PetUsageRefreshButton, PetUsageTray, usePetUsageClock } from './PetUsageView';
import { useCompanionPetSize, useCompanionPetUsageEnabled } from './preferences';
import { usePetUsage } from './usePetUsage';
import { useThreadLongPress } from '../chat/useThreadLongPress';
import { PetMenu } from './PetMenu';
import { usePetPosition } from './usePetPosition';
import { usePetReminder } from './usePetReminder';
import { PetReminder } from './PetReminder';
import type { CompanionPetProps } from './types';
import { guiLanguage, uiText } from '../localization/uiText';
import './companionPet.css';
import './petReminder.less';

function positionedPanel(position: { x: number; y: number }, width: number, height: number): CSSProperties {
  const below = window.innerHeight - position.y - height;
  const left = position.x - 8;
  const right = window.innerWidth - position.x - width - 8;
  const vertical = Math.max(below, position.y);
  // A tall companion leaves little vertical space on short desktop viewports.
  if (vertical < 160 && Math.max(left, right) >= 160) {
    const toRight = right >= left;
    return { left: toRight ? 'calc(100% + 8px)' : 'auto', right: toRight ? 'auto' : 'calc(100% + 8px)',
      top: 'auto', bottom: 0, maxHeight: `min(var(--pet-panel-limit, 19em), ${position.y + height - 8}px)`,
      maxWidth: `min(var(--pet-panel-width, 17em), ${Math.max(left, right)}px)` };
  }
  const panelBelow = below >= position.y;
  return { left: position.x < window.innerWidth / 2 ? 0 : 'auto',
    right: position.x < window.innerWidth / 2 ? 'auto' : 0,
    top: panelBelow ? '100%' : 'auto', bottom: panelBelow ? 'auto' : '100%',
    maxHeight: `min(var(--pet-panel-limit, 19em), ${Math.max(0, vertical - 8)}px)`,
    maxWidth: `min(calc(100vw - 24px), ${Math.max(position.x + width, window.innerWidth - position.x) - 12}px)` };
}

export function CompanionPet({
  items, onOpen, t, onExpandedChange, onStartDrag, floatingWindow = false, usage: suppliedUsage, language = guiLanguage(),
  formatUsageAmount, reply, onReply, initialPanel, usageSource, usageSourceName,
}: CompanionPetProps) {
  const replyItemId = reply?.itemId;
  const { status, waiting, targets } = useMemo(
    () => petActivity(items.filter(item => !item.replyOnly || item.id === replyItemId)), [items, replyItemId]);
  const scale = useCompanionPetSize() / 100;
  const [panel, setPanel] = useState<'tasks' | 'usage' | 'menu' | null>(initialPanel ?? null);
  const pinned = useCompanionPetUsageEnabled();
  const data = usePetUsage(usageSource, !suppliedUsage && pinned);
  const usage = suppliedUsage ?? (data && { ...data, sourceName: usageSourceName });
  const expanded = panel !== null && (pinned || panel !== 'usage');
  const reminder = usePetReminder(expanded);
  const [dismissed, setDismissed] = useState<string>();
  const showReply = !!reply && !expanded && !reminder.visible && dismissed !== reply.key;
  const panelVisible = expanded || showReply || reminder.visible;
  const root = useRef<HTMLDivElement>(null);
  const { trigger, position, dragged, start, move, finish } = usePetPosition(floatingWindow, onStartDrag, root);
  const menu = useThreadLongPress(() => { finish(); setPanel('menu'); });
  const usageButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const now = usePetUsageClock(pinned ? usage?.snapshot : undefined);
  const usageView = usage && { usage, language, t, now, formatAmount: formatUsageAmount };
  const panelId = useId();
  const close = useCallback(() => {
    setPanel(null);
    (panel === 'usage' && usageButton.current ? usageButton : trigger).current?.focus({ preventScroll: true });
  }, [panel, trigger]);
  useEffect(() => { onExpandedChange?.(panelVisible); }, [panelVisible, onExpandedChange]);
  useEffect(() => { if (!pinned && panel === 'usage') setPanel(null); }, [pinned, panel]);
  useEffect(() => {
    if (!expanded) return;
    closeButton.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setPanel(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [expanded, panel]);
  const click = (keyboard: boolean) => {
    if (dragged.current && !keyboard) { dragged.current = false; return; }
    if (panel === 'tasks') { close(); return; }
    if (targets.length === 1) { setPanel(null); onOpen(targets[0]); return; }
    setPanel('tasks');
  };
  const label = waiting ? t('companionPet.pendingCount', { count: waiting }) : t(`companionPet.${status}`);
  const style = {
    '--pet-scale': scale,
    ...(position && { left: position.x, top: position.y, right: 'auto', bottom: 'auto' }),
  } as CSSProperties;
  const panelStyle = !floatingWindow && position && root.current
    ? positionedPanel(position, root.current.offsetWidth, root.current.offsetHeight) : undefined;
  return <div className="companion-pet" ref={root} data-floating={floatingWindow} data-expanded={expanded}
    data-usage={pinned} data-positioned={!!position} {...reminder.boundary}
    style={style} onKeyDown={event => {
      if (event.key === 'Escape' && expanded) { event.stopPropagation(); close(); }
      else if (event.key === 'Escape' && reminder.visible) {
        event.stopPropagation();
        reminder.dismiss();
        trigger.current?.focus({ preventScroll: true });
      }
      else if (event.key === 'Escape' && showReply) { event.stopPropagation(); setDismissed(reply.key); }
    }}>
    <button className="companion-pet-trigger" ref={trigger} aria-label={`${t('companionPet.title')} · ${label}`}
      aria-expanded={targets.length !== 1 ? panel === 'tasks' : undefined}
      aria-controls={panel === 'tasks' ? panelId : undefined}
      type="button" onClick={event => click(event.detail === 0)} onKeyDown={menu.onKeyDown}
      onContextMenu={menu.onContextMenu} onPointerLeave={menu.onPointerLeave}
      onPointerDown={event => { start(event); if (event.pointerType !== 'mouse') menu.onPointerDown(event); }}
      onPointerMove={event => { move(event); if (dragged.current) menu.onPointerCancel(); else menu.onPointerMove(event); }}
      onPointerUp={() => { finish(); menu.onPointerUp(); }}
      onPointerCancel={() => { finish(); menu.onPointerCancel(); }} title={label}>
      <PetStatusBubble status={status} t={t} waiting={waiting} />
      <span className="companion-pet-artwork"><PetPortrait status={status} /></span>
    </button>
    {pinned && usageView && <PetUsageTray {...usageView} buttonRef={usageButton} panelId={panelId} expanded={panel === 'usage'}
      onOpen={() => { if (panel === 'usage') close(); else setPanel('usage'); }} />}
    <PetReminder reminder={reminder} style={panelStyle} language={language} t={t} />
    {showReply && <div className="companion-pet-panel companion-pet-reply" style={panelStyle}>
      <header><small title={reply.title}>{reply.title}</small>
        <button type="button" aria-label={t('companionPet.close')} onClick={() => setDismissed(reply.key)}>
          <X size="1em" />
        </button>
      </header>
      <button className="companion-pet-send" type="button" disabled={reply.status !== 'ready'}
        onClick={() => onReply?.(reply.key)} aria-busy={reply.status === 'sending'}
        aria-label={uiText('client.shared.sendMessage', {}, language) + ' · ' + reply.text}>
        <span>{reply.text}</span><ArrowUp size="1.2em" aria-hidden />
      </button>
      {reply.status === 'failed' && <small role="alert">
        {uiText('client.conversation.couldNotConfirmWhetherTheMessageWasSavedCheckThe', {}, language)}
      </small>}
    </div>}
    {panel === 'menu' && <PetMenu id={panelId} style={panelStyle} pinned={pinned} language={language}
      t={t} onClose={close} />}
    {expanded && panel !== 'menu' && <section className="companion-pet-panel" role="dialog" aria-labelledby={panelId + '-title'}
      id={panelId} style={panelStyle} data-panel={panel}>
      <header><strong id={panelId + '-title'}>{t(panel === 'usage' ? 'companionPet.dataDetails' : 'companionPet.tasks')}</strong>
        <span className="companion-pet-panel-actions">
          {panel === 'usage' && usage && <PetUsageRefreshButton usage={usage} language={language} />}
          <button type="button" ref={closeButton} onClick={close} aria-label={t('companionPet.close')}>
            <X size="1em" />
          </button>
        </span>
      </header>
      {panel === 'usage' && usageView ? <PetUsageDetails {...usageView} /> : <>
        {!targets.length && <p>{t('companionPet.idle')}</p>}
        {targets.map(item => <button type="button" className="companion-pet-item" key={item.id} onClick={() => {
          setPanel(null);
          onOpen(item);
        }}><span>{item.title}</span><small>{t(`companionPet.${item.status}`)}</small></button>)}
      </>}
    </section>}
  </div>;
}
