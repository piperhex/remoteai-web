import { useEffect, useId, useRef } from 'react';
import { Popover, type InputRef } from 'antd';
import { Plus } from 'lucide-react';
import { AppList } from '../Applications';
import { label } from '../model';
import type { Workspace } from '../useWorkspace';
import styles from '../workspace.module.less';
import tabs from './tabs.module.less';

export function AppPicker({ ws }: { ws: Workspace }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<InputRef>(null);
  const id = useId();
  const { pickerOpen: open, setPickerOpen } = ws;
  const disabled = !ws.client || ws.busy || !!ws.layout.drag || !!ws.closing;
  const close = () => { setPickerOpen(false); trigger.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (disabled) setPickerOpen(false);
  }, [disabled, setPickerOpen]);
  useEffect(() => () => setPickerOpen(false), [setPickerOpen]);

  const panel = <div className={tabs.picker} id={id} role="dialog" aria-label={label('open')}
    onBlur={event => {
      const next = event.relatedTarget;
      if (next && next !== trigger.current && !event.currentTarget.contains(next)) setPickerOpen(false);
    }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
    <AppList key={ws.serial} workspace={ws} onPick={close} searchRef={search} />
  </div>;
  return <Popover trigger="click" placement="bottom" arrow={false} open={open}
    onOpenChange={setPickerOpen} afterOpenChange={shown => { if (shown) search.current?.focus(); }}
    getPopupContainer={node => node.closest<HTMLElement>('[data-android-workspace]') ?? document.body}
    content={panel} destroyOnHidden styles={{ root: { paddingInline: 8 }, body: { padding: 0, overflow: 'hidden' } }}>
    <button ref={trigger} type="button" className={styles.action + ' ' + tabs.add}
      title={label('open')} aria-label={label('open')} disabled={disabled}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}>
      <Plus aria-hidden="true" />
    </button>
  </Popover>;
}
