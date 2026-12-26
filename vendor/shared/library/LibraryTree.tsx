import { Dropdown } from 'antd';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import {
  ArrowRight, ChevronDown, ChevronRight, ChevronsDown, ChevronsUp, Download, FileArchive, FileDown, FilePlus2,
  Copy, Ellipsis, Eraser, FileSpreadsheet, FileText, Folder, FolderOpen, FolderPlus, FolderRoot, GalleryVerticalEnd,
  GripVertical, LayoutGrid, MessageSquare, Network, Pencil, Presentation, Projector, Trash2, Upload, X,
} from 'lucide-react';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { displayText as t } from '../localization/messages';
import { rootFolder } from './tree';
import type { TreeRow } from './treeRows';
import type { LibraryAction, LibraryDialogModel, TreeView } from './actions';
import type { useTreeDrag } from './useTreeDrag';

const icons = {
  create: FilePlus2, folder: FolderPlus, rename: Pencil, import: Upload, export: Download, archive: FileArchive,
  delete: Trash2, duplicate: Copy, close: X, clear: Eraser, reference: MessageSquare,
};

export function TreeTools({ view }: { view: TreeView }) {
  const { tree, busy, loaded } = view;
  const root = t('client.notes.root');
  return <div className="notes-tree-tools">
    <div className="notes-root" data-note-drop={rootFolder} data-label={root} title={root}>
      <FolderRoot size={16} /><span>{root}</span>
    </div>
    <button type="button" title={t('client.notes.createFolder')} aria-label={t('client.notes.createFolder')}
      disabled={!loaded || busy} onClick={() => tree.askFolder('create')}>
      <FolderPlus size={17} />
    </button>
    <button type="button" title={t('client.notes.expandAll')} aria-label={t('client.notes.expandAll')}
      disabled={!tree.canExpand} onClick={tree.expand}><ChevronsDown size={17} /></button>
    <button type="button" title={t('client.notes.collapseAll')} aria-label={t('client.notes.collapseAll')}
      disabled={!tree.canCollapse} onClick={tree.collapse}><ChevronsUp size={17} /></button>
  </div>;
}

function navigate(event: KeyboardEvent, view: TreeView, item: TreeRow) {
  const { key } = event;
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'ArrowRight', 'ArrowLeft'].includes(key)) return;
  event.preventDefault();
  const rows = Array.from(event.currentTarget.closest('.notes-rows')!.querySelectorAll<HTMLElement>('.notes-row'));
  const index = view.tree.entries.indexOf(item);
  if (key === 'Home') return rows[0]?.focus();
  if (key === 'End') return rows.at(-1)?.focus();
  if (key === 'ArrowUp') return rows[index - 1]?.focus();
  if (key === 'ArrowDown') return rows[index + 1]?.focus();
  if (item.kind === 'folder' && item.expanded === (key === 'ArrowLeft')) return view.tree.select(item);
  if (key === 'ArrowLeft') {
    const id = item.parentId ?? view.tree.library.folders.index.parent(item);
    return rows[view.tree.entries.findIndex(entry => entry.id === id)]?.focus();
  }
  if (view.tree.entries[index + 1]?.depth > item.depth) rows[index + 1]?.focus();
}

export type FilePreview = (id: string) => ReactNode;
type RowProps = {
  item: TreeRow; view: TreeView; mobile: boolean; preview?: FilePreview; hidden?: boolean; closeFile?(): void;
};

function RowContents({ item, view, mobile, preview }: RowProps) {
  if (item.kind === 'folder') return <>
    {item.expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
    {item.expanded ? <FolderOpen size={18} /> : <Folder size={18} />}
    <strong>{item.title}</strong>
    <small>{item.count}</small>
  </>;
  const icons = { notes: FileText, boards: Presentation, workbooks: mobile ? LayoutGrid : FileSpreadsheet,
    'mind-map': Network, presentations: mobile ? GalleryVerticalEnd : Projector };
  const Icon = item.local ? icons[view.kind] : FileDown;
  return <>
    {preview?.(item.id) ?? <Icon size={19} />}
    <span><strong>{item.title}</strong><small>{item.status}</small><time>{item.date}</time></span>
  </>;
}

type MenuAction = Omit<LibraryAction, 'key'> & { key: keyof typeof icons };

function menuItems({ view, item, mobile, closeFile }: RowProps) {
  const actions: MenuAction[] = [...view.actions(item)];
  if (closeFile) {
    const remove = actions.findIndex(action => action.key === 'delete');
    actions.splice(remove < 0 ? actions.length : remove, 0,
      { key: 'close', label: t('client.projectBrowser.closeFile'), run: closeFile });
  }
  return actions.map(({ key, label, run, disabled }) => {
    const Icon = icons[key];
    return { key, label, icon: <Icon size={mobile ? 18 : 16} />, danger: key === 'delete',
      disabled: view.busy || disabled, onClick: () => run() };
  });
}

export function LibraryRow(props: RowProps) {
  const { item, view, mobile, preview } = props;
  const { busy, tree, kind } = view;
  const prefix = kind === 'workbooks' ? 'workbook' : kind;
  const menu = 'notes-file-menu ' + prefix + '-menu' + (mobile ? ' notes-mobile-menu' : '');
  const items = menuItems(props);
  const clear = item.virtual && items.find(action => action.key === 'clear');
  const folder = item.kind === 'folder';
  const options = !folder && kind === 'mind-map';
  const blocked = !view.active || busy || !!view.dialog;
  // A click inside an editor iframe does not reach the menu's outside-click listener.
  const open = props.hidden || !view.active ? false : undefined;
  const keyDown = (event: KeyboardEvent) => {
    if (event.key !== 'F2') return navigate(event, view, item);
    const rename = items.find(action => action.key === 'rename');
    if (!rename || blocked || rename.disabled) return;
    event.preventDefault();
    rename.onClick();
  };
  const movable = tree.movable(item);
  return <div className="notes-node" role="treeitem" aria-level={item.depth + 1} aria-label={item.title}
    aria-expanded={folder ? item.expanded : undefined} aria-selected={!folder && item.selected}
    data-file={options ? item.id : undefined} data-note-id={item.id}
    data-note-drop={folder && !item.virtual ? item.id : undefined}
    data-label={item.title}
    style={{ '--notes-depth': item.depth } as CSSProperties} onKeyDown={keyDown}>
    <ThreadContextMenu open={open} disabled={blocked} overlayClassName={menu} menu={{ items }}>
      <button className={folder ? 'notes-row notes-folder' : 'notes-row ' + prefix + '-row'} type="button"
        aria-current={!folder && item.selected} aria-keyshortcuts="Shift+F10" title={item.title}
        aria-label={options ? item.title : undefined} onClick={() => { if (!blocked) tree.select(item); }}>
        <RowContents {...{ item, view, mobile, preview }} />
      </button>
    </ThreadContextMenu>
    {clear && <button className="notes-clear" type="button" title={clear.label} aria-label={clear.label}
      disabled={blocked} onClick={clear.onClick}>
      {folder ? <Eraser size={16} /> : <X size={16} />}
    </button>}
    {options && <Dropdown open={open} trigger={['click']} menu={{ items }} overlayClassName={menu} disabled={blocked}>
      <button type="button" className="map-options" aria-haspopup="menu"
        aria-label={t('client.mindMap.fileMenu', { name: item.title })}><Ellipsis size={16} /></button>
    </Dropdown>}
    {movable && <button className="notes-grip" type="button" title={tree.moveLabel(item)}
      aria-label={tree.moveLabel(item)} disabled={busy} onClick={() => tree.askMove(item)}>
      <GripVertical size={16} />
    </button>}
  </div>;
}

export function DragPreview({ preview }: Pick<ReturnType<typeof useTreeDrag>, 'preview'>) {
  if (!preview) return null;
  const { point, folder, title, to } = preview;
  const left = Math.max(8, Math.min(window.innerWidth - 268, point.x + 14));
  const top = Math.max(8, Math.min(window.innerHeight - 60, point.y - 54));
  return <div className="notes-drag-preview" style={{ left, top }} aria-hidden="true">
    {folder ? <Folder size={16} /> : <FileText size={16} />}<span>{title}</span>
    {to && <><ArrowRight size={14} /><span>{to}</span></>}
  </div>;
}

export function DestinationList({ dialog }: { dialog: LibraryDialogModel }) {
  return <div className="notes-destinations" role="group" aria-label={dialog.label}>
    <strong className="notes-delete-target">{dialog.title}</strong>
    {dialog.choices?.map(choice => <button key={choice.id} type="button"
      aria-pressed={dialog.value === choice.id} onClick={() => dialog.change(choice.id)}
      style={{ '--notes-depth': choice.depth } as CSSProperties}>
      {choice.id ? <Folder size={16} /> : <FolderRoot size={16} />}<span>{choice.title}</span>
    </button>)}
  </div>;
}
