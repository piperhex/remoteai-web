import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { theme } from 'antd';
import { X } from 'lucide-react';
import { randomUUID } from '../crypto/randomUUID';
import { browserOfficeFrame } from '../file-preview/office/browserScript';
import { LibraryDialog } from '../library/LibraryDialog';
import { LibrarySidebar, LibraryWelcome } from '../library/LibrarySidebar';
import { folderPreferences } from '../library/preferences';
import { browserPreferences, useBrowserFolders } from '../library/useBrowserFolders';
import { useFileSidebar } from '../library/useFileSidebar';
import { displayText as t } from '../localization/messages';
import { pickPresentation, savePresentationCopy } from './browserFiles';
import { browserPresentations } from './browserStore';
import { PresentationLibrary } from './library';
import { PresentationWorkspace, type PresentationHandle } from './PresentationWorkspace';
import { usePresentations } from './usePresentations';
import './presentation.less';

interface Props { scope: string; mobile?: boolean; onBack(): void }

function Notice({ view }: { view: ReturnType<typeof usePresentations> }) {
  if (!view.message) return null;
  return <div role="alert" className="notes-notice notes-download">
    <span>{view.message}</span>
    {view.retry && <button type="button" onClick={view.retry}>{t('client.notes.retry')}</button>}
    {view.dismiss && <button type="button" aria-label={t('client.notes.dismiss')} onClick={view.dismiss}>
      <X size={16} />
    </button>}
  </div>;
}

export function PresentationPage({ scope, mobile = false, onBack }: Props) {
  const library = useMemo(() => new PresentationLibrary({
    scope, preferences: folderPreferences('presentations', browserPreferences),
    store: browserPresentations(scope), randomId: randomUUID,
  }), [scope]);
  useBrowserFolders(library.folders, scope, 'presentations');
  const workspace = useRef<PresentationHandle>(null);
  const [saving, setSaving] = useState(false);
  const view = usePresentations(library, {
    onBack, pick: pickPresentation, saveCopy: savePresentationCopy, dirty: library.editorDirty, saving,
    guard: next => workspace.current?.guard(next),
    exportCurrent: () => workspace.current?.exportCopy(),
    flush: async () => workspace.current?.flush() ?? false,
  });
  const { list, current, active } = view;
  const sidebar = useFileSidebar(mobile, list.selected, view.back);
  const page = useRef<HTMLElement>(null);
  const space = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Showing the footer takes space from the last visible row. Respect later scrolling and collapse.
    if (!mobile && current) page.current?.querySelector('.notes-row[aria-current=true]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [mobile, current]);
  useLayoutEffect(() => {
    // A pending switch can take time to read a large file. Do not accept edits we can no longer keep.
    if (space.current) space.current.inert = library.replacing;
  }, [library.replacing]);
  const { token } = theme.useToken();
  const className = 'library-page presentations-page' + (mobile ? ' notes-mobile' : '');
  const bytes = current?.bytes;
  const file = useMemo(() => bytes ? new Blob([bytes.slice().buffer]) : null, [bytes]);
  async function save(name: string, content: Uint8Array) {
    if (!current || current.info.id !== library.current?.info.id) return false;
    return library.save(content, name);
  }
  return <section ref={page} className={className} hidden={!active} aria-busy={list.busy} aria-label={list.title}
    style={{ fontSize: mobile ? undefined : token.fontSize }}>
    {(!mobile || !current) && <LibrarySidebar view={list} mobile={mobile} sidebar={sidebar}>
      {!current && <Notice view={view} />}
    </LibrarySidebar>}
    <div ref={space} className="notes-workspace" hidden={mobile && !current}>
      {current && <Notice view={view} />}
      {current && <PresentationWorkspace key={current.info.id} editorKey={library.editorKey} ref={workspace}
        mobile={mobile} active={active} assistant={view.assistant}
        initial={{ name: current.info.name, file }} sidebar={sidebar} onBack={() => library.close()}
        onDirtyChange={library.editorChanged}
        onSavingChange={setSaving} loadFrame={browserOfficeFrame}
        onSave={save} saveCopy={savePresentationCopy} />}
      {!mobile && !current && <LibraryWelcome view={list} />}
    </div>
    {list.dialog && <LibraryDialog dialog={list.dialog} mobile={mobile} />}
  </section>;
}
