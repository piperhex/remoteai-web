import { Spin, theme } from 'antd';
import { Check, Clipboard, Download, FileDown, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { copyText } from '../clipboard';
import { displayText as t } from '../localization/messages';
import type { NativeFileDrop } from '../remote-chat/views/composerProps';
import type { NoteLibrary } from './library';
import { useNotes, type NoteDownloads, type NotesView } from './useNotes';
import { FileSidebarButton } from '../library/FileSidebarButton';
import { useFileSidebar, type FileSidebar } from '../library/useFileSidebar';
import { LibrarySidebar, LibraryWelcome } from '../library/LibrarySidebar';
import { LibraryDialog } from '../library/LibraryDialog';
import { BrowserEditor } from './BrowserEditor';
import { browserMarkdown, browserNoteFiles, useNoteDrop } from './browserFiles';
import { useOpenLibraryFile } from '../library/useOpenLibraryFile';

interface PageProps {
  library: NoteLibrary; onBack(): void; downloads: NoteDownloads; mobile?: boolean; nativeDrop?: NativeFileDrop;
}

export function NotesPage({ library, onBack, downloads, mobile = false, nativeDrop }: PageProps) {
  const view = useNotes(library, onBack, browserNoteFiles, downloads);
  const drop = useNoteDrop(view, nativeDrop);
  useOpenLibraryFile(view.list, async file => {
    const previous = library.active;
    await view.files.importFiles(async () => browserMarkdown([file]));
    return !!library.active && library.active !== previous;
  });
  const sidebar = useFileSidebar(mobile, view.list.selected, view.back);
  const { token } = theme.useToken();
  return <section ref={drop.target} {...drop.handlers} hidden={!view.active}
    className={mobile ? 'library-page notes-page notes-mobile' : 'library-page notes-page'}
    style={{ fontSize: mobile ? undefined : token.fontSize }} aria-label={t('client.notes.title')}>
    {(!mobile || !view.row) && <LibrarySidebar view={view.list} mobile={mobile} sidebar={sidebar}>
      {!view.row && <Notice view={view} />}
    </LibrarySidebar>}
    {(!mobile || view.row) && <div className="notes-workspace">
      {view.row ? <NoteEditor view={view} mobile={mobile} sidebar={sidebar} nativeDrop={!!nativeDrop} />
        : <LibraryWelcome view={view.list} />}
    </div>}
    {drop.dragging && <div className="notes-drop"><span><Upload size={22} />{t('client.notes.drop')}</span></div>}
    {view.dialog && <LibraryDialog dialog={view.dialog} mobile={mobile} />}
  </section>;
}

function Sync({ view }: { view: NotesView }) {
  if (!view.library.signedIn && !view.library.storageError) return null;
  return <button type="button" aria-label={t('client.notes.refresh')} title={t('client.notes.refresh')}
    disabled={view.library.syncing} onClick={() => void view.retry()}>
    <RefreshCw size={18} aria-hidden="true" className={view.library.syncing ? 'spin' : ''} />
  </button>;
}

function Notice({ view }: { view: NotesView }) {
  if (!view.notice) return null;
  return <div className={view.openDownloads ? 'notes-notice notes-download' : 'notes-notice'} role="status">
    <span>{view.notice}</span>
    {view.openDownloads && <button type="button" onClick={view.openDownloads}>
      {t('client.mobile.view.db8db0')}
    </button>}
    {view.canRetry && <button type="button" onClick={() => void view.retry()}>{t('client.notes.retry')}</button>}
    {view.dismissible && <button type="button" aria-label={t('client.notes.dismiss')}
      onClick={() => view.library.notify()}><X size={16} /></button>}
  </div>;
}

function NoteEditor({ view, mobile, nativeDrop, sidebar }: {
  view: NotesView; mobile: boolean; nativeDrop: boolean; sidebar?: FileSidebar;
}) {
  const { copy, library, row } = view;
  return <>
    <header className="notes-heading">
      <FileSidebarButton sidebar={sidebar} backLabel={t('client.notes.back')} onBack={view.back} />
      <span className="notes-status" role="status">{view.status}</span>
      {mobile && <Sync view={view} />}
      <button type="button" title={t('client.notes.export')} aria-label={t('client.notes.export')}
        disabled={!copy || view.files.busy} onClick={() => row && view.files.exportNote(row.id)}>
        <Download size={18} />
      </button>
      <button type="button" title={t('client.notes.copyText')} aria-label={t('client.notes.copyText')} disabled={!copy}
        onClick={() => void view.copyText(copyText)}>
        {library.notice === 'copied' ? <Check size={18} /> : <Clipboard size={18} />}
      </button>
      <button type="button" title={t('client.notes.delete')} aria-label={t('client.notes.delete')}
        className="notes-delete" onClick={() => row && view.ask('delete', row.id)}><Trash2 size={18} /></button>
    </header>
    <Notice view={view} />
    {view.newer && <div className="notes-notice"><span>{view.newer}</span>
      <button type="button" disabled={library.fetching} onClick={() => void library.latest()}>
        {t('client.notes.latest')}
      </button>
    </div>}
    <input className="notes-name" type="text" placeholder={t('client.notes.titleHint')}
      aria-label={t('client.notes.titleHint')} value={copy?.title ?? row?.remote?.title ?? ''} readOnly={!copy}
      onChange={event => library.edit({ title: event.currentTarget.value })} />
    {copy ? <BrowserEditor key={library.editorKey} mobile={mobile} view={view}
      nativeDrop={nativeDrop} />
      : <div className="notes-welcome">{library.fetching ? <Spin /> : <FileDown size={32} />}</div>}
  </>;
}
