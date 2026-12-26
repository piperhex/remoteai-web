import { useEffect, useRef, useState } from 'react';
import { Button, Dropdown, Modal, type MenuProps } from 'antd';
import { ArrowLeft, ArrowRight, ArrowUpRight, CircleX, Ellipsis, GalleryHorizontal,
  PanelLeftOpen, PanelsTopLeft, Pin, PinOff, SquareArrowOutUpRight, X } from 'lucide-react';
import { ThreadContextMenu } from '../../chat/ThreadContextMenu';
import { AppIcon } from '../Applications';
import { label } from '../model';
import type { Session } from '../protocol';
import type { Workspace } from '../useWorkspace';
import { MAIN, NEW, type WindowState } from './types';
import { useStrip, useTabDrag } from './useTabDrag';
import styles from '../workspace.module.less';
import tabs from './tabs.module.less';

function tabMenu(ws: Workspace, tab: Session): MenuProps {
  const view = ws.window;
  const index = ws.tabs.findIndex(item => item.id === tab.id);
  const other = ws.layout.windows.filter(w => w.id !== MAIN && w.id !== view?.id && w.tabs.length);
  const move = (target: string, index?: number) => () =>
    ws.port?.act({ kind: 'move', target, index, all: false, id: tab.id });
  const menuItem = (target: WindowState) => {
    const app = ws.sessions.find(s => s.id === target.selected)?.app.name ?? label('title');
    const title = label('windowName', { number: target.number, app });
    return { key: target.id, label: <span className={tabs.destination} title={title}>{title}</span>,
      onClick: move(target.id) };
  };
  return { items: [
    { key: 'new', label: label('newWindow'), disabled: !tab.connected,
      icon: <SquareArrowOutUpRight size={15} />, onClick: move(NEW) },
    ...(ws.detached ? [{ key: 'main', label: label('toMain'), icon: <PanelsTopLeft size={15} />,
      onClick: move(MAIN) }] : []),
    ...(other.length ? [{ key: 'other', label: label('toWindow'), icon: <ArrowUpRight size={15} />,
      disabled: !tab.connected, children: other.map(menuItem) }] : []),
    { type: 'divider' },
    { key: 'left', label: label('moveLeft'), icon: <ArrowLeft size={15} />, disabled: !index,
      onClick: move(view?.id ?? MAIN, index - 1) },
    { key: 'right', label: label('moveRight'), icon: <ArrowRight size={15} />, disabled: index >= ws.tabs.length - 1,
      onClick: move(view?.id ?? MAIN, index + 2) },
    { type: 'divider' },
    { key: 'close', label: label('close'), danger: true, icon: <CircleX size={15} />, onClick: () => ws.close(tab) },
  ] };
}

interface TabProps {
  tab: Session;
  ws: Workspace;
  drag: ReturnType<typeof useTabDrag>;
  shift: number;
}

function Tab({ ws, tab, drag, shift }: TabProps) {
  const selected = ws.window?.selected === tab.id;
  const ref = useRef<HTMLDivElement>(null);
  const moving = ws.layout.drag?.id === tab.id || ws.outgoing?.ids.includes(tab.id);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  const menu = tabMenu(ws, tab);
  return <ThreadContextMenu menu={menu} overlayClassName={styles.menu} disabled={ws.busy}>
    <div ref={ref} className={styles.tab + ' ' + tabs.tab} data-active={selected} data-tab-id={tab.id}
      data-moving={!!moving} style={{ transform: shift ? 'translateX(' + shift + 'px)' : undefined }}>
      <button type="button" role="tab" aria-selected={selected} aria-label={tab.app.name}
        title={tab.app.name + ' · ' + tab.serial} onPointerDown={event => {
          if (!ws.busy && tab.connected) drag.start(tab.id, event);
        }} onClick={event => {
          if (!ws.busy && (!tab.connected || !event.detail || drag.clicked())) ws.select(tab);
        }}>
        <AppIcon app={tab.app} /><span className={styles.name}>{tab.app.name}</span>
        <span role="img" className={styles.dot} data-online={tab.connected}
          aria-label={label(tab.connected ? 'running' : 'disconnected')} />
      </button>
      <button type="button" className={styles.action} disabled={ws.busy}
        aria-label={label('closeApp', { app: tab.app.name })} onClick={() => ws.close(tab)}><X /></button>
    </div>
  </ThreadContextMenu>;
}

function CloseWindow({ ws }: { ws: Workspace }) {
  const [ending, setEnding] = useState(false);
  const dismiss = () => ws.port?.dismiss();
  const first = ws.active ?? ws.tabs[0];
  const move = () => {
    if (!first || !ws.port) return;
    dismiss();
    void ws.port.act({ kind: 'move', id: first.id, target: MAIN, all: true });
  };
  return <Modal centered open title={label('closeWindowTitle')} onCancel={dismiss} width={432}
    footer={<div className={tabs.closeActions}>
      <Button danger loading={ending} onClick={() => {
        setEnding(true);
        void ws.port?.endAll().catch(() => ws.refresh()).finally(() => setEnding(false));
      }}>{label('endAll')}</Button>
      <Button disabled={ending} onClick={dismiss}>{label('cancel')}</Button>
      <Button type="primary" autoFocus disabled={ending} onClick={move}>{label('toMain')}</Button>
    </div>}>
    <p className={tabs.closeHint}>{label('closeWindowHint')}</p>
  </Modal>;
}

function WindowTools({ ws }: { ws: Workspace }) {
  const pinned = !!ws.window?.pinned;
  const PinIcon = pinned ? PinOff : Pin;
  const pin = label(pinned ? 'unpinWindow' : 'pinWindow');
  const menu = ws.active && tabMenu(ws, ws.active);
  return <div className={tabs.tools}>
    <button type="button" className={styles.action} title={label('returnWorkspace')}
      aria-label={label('returnWorkspace')} onClick={ws.port?.back}><PanelsTopLeft /></button>
    {ws.port?.native && <button type="button" className={styles.action} title={pin} aria-label={pin}
      aria-pressed={pinned} onClick={() => ws.port?.act({ kind: 'pin', pinned: !pinned })}><PinIcon /></button>}
    {menu && ws.active && <Dropdown trigger={['click']} menu={menu} overlayClassName={styles.menu}>
      <button type="button" className={styles.action} disabled={ws.busy}
        aria-label={label('tabMenu', { app: ws.active.app.name })}><Ellipsis /></button>
    </Dropdown>}
    {!ws.port?.native && <button type="button" className={styles.action} title={label('closeWindow')}
      aria-label={label('closeWindow')} onClick={ws.port?.closeWindow}><X /></button>}
  </div>;
}

function Chip({ tab }: { tab: Session }) {
  return <><AppIcon app={tab.app} /><span className={styles.name}>{tab.app.name}</span></>;
}

interface TabBox { left: number; width: number }

/** Measure untransformed slots. A local reorder leaves a single gap the size of
 * the moving tab, even while the remaining labels animate past the pointer. */
function insertionPreview(boxes: TabBox[], slot: number | undefined, from: number, strip: HTMLElement | null) {
  const available = strip?.clientWidth || 420;
  const scroll = strip?.scrollLeft ?? 0;
  const gap = 4;
  const width = boxes[from]?.width ?? Math.min(146, Math.max(72, available / 3));
  const span = width + gap;
  const end = (boxes.at(-1)?.left ?? -gap) + (boxes.at(-1)?.width ?? 0) + gap;
  const start = slot === undefined ? 0 : boxes[slot]?.left ?? end;
  const before = slot !== undefined && from >= 0 && from < slot;
  const left = Math.max(scroll, Math.min(start - (before ? span : 0), scroll + available - width));
  const shift = (index: number) => {
    if (slot === undefined || from === index) return 0;
    if (from < 0) return index >= slot ? span : 0;
    if (index > from && index < slot) return -span;
    if (index >= slot && index < from) return span;
    return 0;
  };
  return { shift, left, width };
}

export function TabStrip({ ws, expand }: { ws: Workspace; expand?: () => void }) {
  const drag = useTabDrag(ws.port);
  const { hit, id } = ws.layout.drag ?? {};
  const target = hit && hit.target === ws.window?.id ? hit : undefined;
  const dockable = ws.visible && !ws.window?.fullscreen && !ws.closing;
  const { ref, geometry, slot } = useStrip(ws.port, ws.tabs.map(item => item.id).join('/'), dockable, target);
  const held = ws.sessions.find(tab => tab.id === (id ?? drag.pointer?.id));
  const floating = ws.sessions.find(tab => tab.id === ws.preview?.id);
  const from = ws.tabs.findIndex(item => item.id === id);
  const { left, width, shift } = insertionPreview(geometry, slot, from, ref.current);
  return <>
    <div className={styles.strip}>
      {expand && <button type="button" className={styles.action} onClick={expand}
        aria-label={label('expand')} title={label('expand')}><PanelLeftOpen /></button>}
      <div className={styles.tabs + ' ' + tabs.dock} role="tablist" aria-label={label('tabs')}
        data-docking={slot !== undefined} ref={ref}>
        {!ws.tabs.length && !floating && slot === undefined && <div className={tabs.dropHere}>
          <GalleryHorizontal size="1.18em" />{label('dockHere')}
        </div>}
        {ws.tabs.map((tab, i) => <Tab key={tab.id} ws={ws} tab={tab} drag={drag} shift={shift(i)} />)}
        {floating && <div className={styles.tab} data-active="true"><Chip tab={floating} /></div>}
        {held && slot !== undefined && <div className={tabs.insertion} role="status"
          aria-label={label('dockPreview')} style={{ left, width }}><Chip tab={held} /></div>}
      </div>
      {ws.detached && <WindowTools ws={ws} />}
    </div>
    {held && drag.pointer && !hit && !ws.layout.drag?.floating && <div className={tabs.ghost} aria-hidden="true"
      style={{ left: drag.pointer.point.x + 12, top: drag.pointer.point.y + 16 }}><Chip tab={held} /></div>}
    {ws.closing && ws.tabs.length > 0 && <CloseWindow ws={ws} />}
  </>;
}
