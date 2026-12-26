import type { ReactNode } from 'react';
import { Spin } from 'antd';
import { ChevronLeft, CloudOff, FileSpreadsheet, GalleryVerticalEnd, LayoutGrid, LockKeyhole, Network, NotebookPen,
  Plus, Presentation, Projector, RefreshCw, Search, Upload } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import type { LibraryList } from './actions';
import { DragPreview, LibraryRow, TreeTools, type FilePreview } from './LibraryTree';
import { useTreeDrag } from './useTreeDrag';
import type { FileSidebar } from './useFileSidebar';
import './library.less';

type Props = { view: LibraryList; mobile: boolean; sidebar?: FileSidebar; children?: ReactNode; preview?: FilePreview };

export function LibraryWelcome({ view, mobile = false }: { view: LibraryList; mobile?: boolean }) {
  const icons = { notes: NotebookPen, workbooks: mobile ? LayoutGrid : FileSpreadsheet,
    boards: Presentation, 'mind-map': Network, presentations: mobile ? GalleryVerticalEnd : Projector };
  const Icon = icons[view.kind];
  const prefix = view.kind === 'workbooks' ? 'workbook' : view.kind;
  return <div className={'notes-welcome ' + prefix + '-welcome'}>
    <div className="notes-emblem"><Icon size={36} /></div>
    <strong>{view.tree.hasFiles ? view.select : view.empty}</strong>
    <p>{view.hint}</p>
    <button type="button" className={'notes-primary ' + prefix + '-primary'}
      onClick={view.tree.create} disabled={!view.loaded || view.busy}>
      <Plus size={17} />{view.createLabel}
    </button>
  </div>;
}

function Header({ view, prefix }: { view: LibraryList; prefix: string }) {
  const { refresh, tree, searchLabel, importFile, createLabel } = view;
  const disabled = !view.loaded || view.busy;
  return <>
    <header className={'notes-heading ' + prefix + '-heading'}>
      <button type="button" aria-label={t('client.discovery.back')} onClick={view.back}>
        <ChevronLeft size={22} />
      </button>
      <h1>{view.title}</h1>
      {refresh && <button type="button" aria-label={refresh.label} title={refresh.label}
        disabled={refresh.busy} onClick={refresh.run}>
        <RefreshCw size={18} aria-hidden="true" className={refresh.busy ? 'spin' : ''} />
      </button>}
      {importFile && <button type="button" aria-label={importFile.label} title={importFile.hint ?? importFile.label}
        disabled={disabled} onClick={() => importFile.run()}><Upload size={18} /></button>}
      <button type="button" aria-label={createLabel} title={createLabel} className={'notes-add ' + prefix + '-add'}
        disabled={disabled} onClick={tree.create}><Plus size={21} /></button>
    </header>
    <label className={'notes-search ' + prefix + '-search'}>
      <Search size={16} />
      <input type="search" value={tree.search} placeholder={searchLabel}
        aria-label={searchLabel} onChange={event => tree.setSearch(event.currentTarget.value)} />
    </label>
  </>;
}

export function LibrarySidebar({ view, mobile, sidebar, children, preview }: Props) {
  const { tree, selected, offline, kind } = view;
  const { entries, search } = tree;
  const drag = useTreeDrag(view);
  const hidden = sidebar?.expanded === false;
  const prefix = kind === 'workbooks' ? 'workbook' : kind;
  return <aside id={sidebar?.id} hidden={hidden}
    className={'notes-library ' + prefix + '-library'} onPointerDownCapture={drag.start}>
    <Header view={view} prefix={prefix} />
    <TreeTools view={view} />
    {children}
    <div className={'notes-rows ' + prefix + '-rows'} role="tree" aria-label={view.title}>
      {!view.loaded && !view.loadingFailed && <Spin />}
      {view.loaded && !entries.length && (search.trim() ? <p>{view.noResults}</p>
        : mobile ? <LibraryWelcome view={view} mobile /> : null)}
      {entries.map(item => <LibraryRow key={item.id} item={item} view={view} mobile={mobile} preview={preview}
        hidden={hidden} closeFile={item.kind === 'file' && item.selected ? sidebar?.closeFile : undefined} />)}
    </div>
    <DragPreview preview={drag.preview} />
    {(selected || mobile && entries.length > 0) && <footer>
      {offline ? <CloudOff size={14} /> : <LockKeyhole size={14} />}{view.hint}
    </footer>}
  </aside>;
}
