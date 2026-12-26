import { useLayoutEffect, useRef, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { displayText, t } from '../../../../shared/localization/browserClient';
import type { MobileFileActions } from '../../../../shared/project-explorer/useMobileFileActions';
import type { ProjectBrowserHandle } from '../../../../shared/project-browser/ProjectBrowser';
import ProjectBrowserWithPreview from '../../../../shared/project-browser/views/ProjectBrowserWithPreview';
import { useGitTheme } from '../../../../shared/git/views/gitTheme';
import '../../../../shared/project-browser/views/projectBrowserDrawer.css';
import '../../../../shared/project-browser/workbookScrollbar.less';
import './filePresentation.less';

/** Use the same revision-aware project editor as the conversation drawer and the native file browser. */
export default function FilePresentation({ active, connected, host, target, onClose }: {
  active: boolean; connected: boolean; host: MobileFileActions['presentationHost'];
  target: NonNullable<MobileFileActions['presentation']>; onClose: () => void;
}) {
  const { cwd, path, client } = target;
  const dialog = useRef<HTMLDialogElement>(null);
  const browser = useRef<ProjectBrowserHandle>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const theme = useGitTheme();
  const title = t('client.projectBrowser.browseFiles');
  const close = async () => {
    if (await browser.current?.flushEditors() !== false) onClose();
  };
  useLayoutEffect(() => {
    const element = dialog.current!;
    if (active && !element.open) element.showModal();
    return () => element.close();
  }, [active]);
  return <dialog className="files-presentation project-browser-drawer" ref={dialog} aria-label={title} style={theme}
    onCancel={event => { event.preventDefault(); browser.current?.requestClose(); }}>
    {!fullscreen && <header>
      <FolderOpen size={21} />
      <div><strong>{title}</strong><small>{cwd.split(/[\\/]/).filter(Boolean).at(-1) || cwd}</small></div>
      <button type="button" aria-label={t('client.projectBrowser.closeFileBrowser')} onClick={() => void close()}>
        <X size={24} />
      </button>
    </header>}
    <ProjectBrowserWithPreview ref={browser} active={active} t={displayText} client={client} connected={connected}
      cwd={cwd} host={host} initialPresentation={path}
      onFullscreenChange={setFullscreen} onClose={() => void close()} />
  </dialog>;
}
