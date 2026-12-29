import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Button, Modal, Select, Switch, theme } from 'antd';
import { ArrowRight, Crosshair, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AppIcon } from './Applications';
import { imeKey } from './ime';
import { androidKeyOptions, DEFAULT_KEYMAP, keyboardSource, mouseSource, sourceName,
  type Keymap, type Location, type Mapping } from './keymap';
import { KeymapPreview, type Draft } from './KeymapPreview';
import { label } from './model';
import type { AndroidApp } from './protocol';
import type { Video } from './useVideo';
import styles from './keymap.module.less';

interface Props {
  app: AndroidApp;
  canvas: HTMLCanvasElement;
  keymap: Video['keymap'];
  close: () => void;
}

const draft = (map: Keymap): Draft[] => map.bindings.map((item, id) => ({ ...item, id }));
const complete = (row: Draft): row is Draft & Mapping => !!row.source && row.target !== undefined;

function useEditor(initial: Keymap) {
  const [rows, setRows] = useState(() => draft(initial));
  const [enabled, setEnabled] = useState(initial.enabled);
  const [selected, select] = useState<number>();
  const [recording, record] = useState<number>();
  const [error, warn] = useState<'keymapUnsupported' | 'keymapDuplicate' | 'keymapFailed'>();
  const next = useRef(rows.length);
  const active = rows.find(row => row.id === selected);
  const update = (id: number, change: Partial<Mapping>) => {
    warn(undefined);
    select(id);
    setRows(current => current.map(item => item.id === id ? { ...item, ...change } : item));
  };
  const assign = (id: number, source?: string) => {
    if (!source) return warn('keymapUnsupported');
    if (rows.some(item => item.source === source && item.id !== id)) return warn('keymapDuplicate');
    update(id, { source });
    record(undefined);
  };
  const add = (target?: Location) => {
    const id = next.current++;
    setRows([...rows, { id, source: '', target }]);
    select(id);
    record(id);
    warn(undefined);
  };
  const pick = (target: Location) => {
    if (!active || typeof active.target === 'number') return add(target);
    update(active.id, { target });
    if (!active.source) record(active.id);
  };
  const remove = (id: number) => {
    setRows(rows.filter(row => row.id !== id));
    warn(undefined);
  };
  const reset = () => {
    setRows(draft(DEFAULT_KEYMAP));
    setEnabled(true);
    select(undefined);
    record(undefined);
    warn(undefined);
  };
  return { enabled, setEnabled, rows, add, remove, active, select, pick, recording, record, update, assign,
    error, warn, reset };
}

type Editor = ReturnType<typeof useEditor>;
interface RowProps { editor: Editor; row: Draft; number: number }

function RecordKey({ editor, row: { id, source }, number }: RowProps) {
  const recording = editor.recording === id;
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (recording) button.current?.focus();
  }, [recording]);
  const end = () => { editor.record(undefined); editor.warn(undefined); };
  return <Button ref={button} aria-label={label('keymapRecord', { number })} className={styles.trigger}
    type={recording ? 'primary' : 'default'} aria-pressed={recording} onBlur={() => { if (recording) end(); }}
    onClick={() => editor.record(recording ? undefined : id)}
    onContextMenu={event => event.preventDefault()} onAuxClick={event => event.preventDefault()}
    onPointerDown={event => {
      const mouse = mouseSource(event.button);
      if (!mouse) return;
      event.preventDefault();
      editor.assign(id, mouse);
    }}
    onKeyDown={event => {
      if (!recording || event.key === 'Tab' || imeKey(event.nativeEvent)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') return end();
      if (!event.repeat) editor.assign(id, keyboardSource(event.nativeEvent));
    }}>
    {recording ? label('keymapPress') : source ? sourceName(source) : label('keymapUnset')}
  </Button>;
}

function MappingRow(props: RowProps) {
  const { row, editor, number } = props;
  const { id, target } = row;
  const current = editor.active?.id === id;
  const ref = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const touch = typeof target === 'object' ? <span className={styles.position}>
    <Crosshair size="1em" />{Math.round(100 * target.x)}%, {Math.round(100 * target.y)}%
  </span> : label('touchPoint');
  return <li ref={ref} className={styles.row} data-current={current}
    onFocus={() => editor.select(id)} onClick={() => editor.select(id)}>
    <RecordKey {...props} />
    <ArrowRight size="1.1em" aria-hidden="true" />
    <Select<number | 'touch'> aria-label={label('keymapAction', { number })} virtual={false}
      classNames={{ popup: { root: styles.options } }}
      getPopupContainer={(node: HTMLElement) => node.closest<HTMLElement>('.ant-modal-content') ?? document.body}
      value={typeof target === 'number' ? target : 'touch'}
      options={[{ value: 'touch', label: label('touchPoint') }, ...androidKeyOptions()]}
      labelRender={option => option.value === 'touch' ? touch : option.label}
      onChange={value => editor.update(id, { target: value === 'touch' ? undefined : value })} />
    <Button type="text" aria-label={label('keymapRemove', { number })}
      icon={<Trash2 size="1.1em" />} onClick={() => editor.remove(id)} />
  </li>;
}

function MappingList({ editor }: { editor: Editor }) {
  const { rows, error, enabled, active, recording } = editor;
  const needsPoint = active && active.target === undefined && recording === undefined;
  const tip = needsPoint ? 'keymapChoosePoint' : enabled ? 'keymapHint' : 'keymapPaused';
  return <div className={styles.editor}>
    <div className={styles.headings}>
      <span>{label('keymapTrigger')}</span><span>{label('keymapTarget')}</span>
    </div>
    <ul className={styles.list} aria-label={label('keymap')}>
      {rows.map((row, index) => <MappingRow key={row.id} row={row} editor={editor} number={index + 1} />)}
    </ul>
    <div className={styles.add}>
      <Button type="dashed" block icon={<Plus size="1.1em" />} onClick={() => editor.add()}>
        {label('keymapAdd')}
      </Button>
      <p role={error ? 'alert' : 'status'} data-highlight={!!needsPoint}>{label(error ?? tip)}</p>
    </div>
  </div>;
}

export function KeymapDialog({ app, canvas, keymap, close }: Props) {
  const { token } = theme.useToken();
  const editor = useEditor(keymap.read());
  const { rows, enabled, active, select, pick, setEnabled } = editor;
  const palette = { '--line': token.colorBorderSecondary, '--muted': token.colorTextSecondary,
    '--subtle': token.colorFillQuaternary, '--accent': token.colorPrimary, '--active': token.controlItemBgActive,
    '--danger': token.colorError, '--caption': token.fontSizeSM + 'px' } as CSSProperties;
  const save = () => {
    if (!rows.every(complete)) return;
    const bindings = rows.map(({ source, target }) => ({ source, target }));
    if (!keymap.apply({ enabled, bindings })) return editor.warn('keymapFailed');
    close();
    requestAnimationFrame(() => { if (canvas.isConnected) canvas.focus({ preventScroll: true }); });
  };
  const footer = <div className={styles.footer}>
    <Button type="text" icon={<RotateCcw size="1em" />} onClick={editor.reset}>{label('keymapReset')}</Button>
    <Button onClick={close}>{label('cancel')}</Button>
    <Button type="primary" disabled={!rows.every(complete) || editor.recording !== undefined} onClick={save}>
      {label('keymapSave')}
    </Button>
  </div>;
  return <Modal open centered width={830} title={label('keymap')} styles={{ wrapper: palette }}
    wrapClassName={styles.wrapper} onCancel={close} footer={footer}>
    <div className={styles.header}>
      <AppIcon app={app} /><strong>{app.name}</strong>
      <label>{label('keymapEnabled')}
        <Switch size="small" checked={enabled} onChange={setEnabled} aria-label={label('keymapEnabled')} />
      </label>
    </div>
    <div className={styles.content}>
      <div className={styles.guide}>
        <KeymapPreview canvas={canvas} rows={rows} active={active} select={select} pick={pick} />
        <p>{label('keymapTouchHint')}</p>
      </div>
      <MappingList editor={editor} />
    </div>
  </Modal>;
}
