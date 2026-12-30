import { useCallback, useEffect, useState, type KeyboardEvent, type RefObject } from 'react';
import { ConfigProvider } from 'antd';
import { projectIdentity } from '../../chat/projectPaths';
import { usePresentationLinksContext } from '../../chat/projectPresentation';
import { displayText, getLocale, t } from '../../localization/browserClient';
import { ProjectExplorer } from '../../project-explorer/ProjectExplorer';
import { directoryProject } from '../../remote-chat/projectDirectories';
import type { BrowserHost } from '../entryActions';
import type { ProjectBrowserHandle } from '../ProjectBrowser';
import type { ProjectBrowserClient } from '../protocol';
import ProjectBrowserWithPreview from './ProjectBrowserWithPreview';

interface Props {
  browser: RefObject<ProjectBrowserHandle>;
  client: ProjectBrowserClient;
  cwd: string;
  connected: boolean;
  active: boolean;
  load?: ProjectBrowserClient['directories'];
  host: BrowserHost;
  onClose: () => void;
}

/** The workspace tab belongs to the conversation project, even while browsing a different folder. */
export default function WorkspaceFileBrowser(props: Props) {
  const { browser, cwd, client, connected, active, load } = props;
  const [folder, setFolder] = useState(cwd);
  const [retained, setRetained] = useState<string[]>([]);
  const [trigger, setTrigger] = useState<HTMLButtonElement>();
  const close = () => { setTrigger(undefined); trigger?.focus(); };
  const dismiss = (event: KeyboardEvent) => {
    // Focus stays on the folder button until the dialog's opening animation finishes.
    if (!trigger || event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation(); close();
  };
  const select = useCallback((path: string) => {
    const id = projectIdentity(path);
    const next = [cwd, folder, ...retained].find(item => projectIdentity(item) === id) ?? path;
    if (next === folder) return;
    // Keep editors with open tabs mounted for autosave, undo and unsaved-change protection.
    const keep = browser.current?.snapshot().tabs.length;
    const others = retained.filter(item => item !== next);
    setRetained(keep ? [...others, folder] : others);
    setFolder(next);
  }, [browser, cwd, folder, retained]);
  const request = usePresentationLinksContext()?.request;
  useEffect(() => {
    if (!active || !connected || !load) setTrigger(undefined);
  }, [active, connected, load]);
  useEffect(() => {
    // Reopening a closed tab and following a file link both start at the conversation project.
    if (!load || (active && request?.cwd === cwd)) select(cwd);
  }, [active, request, cwd, load, select]);
  const fullscreen = trigger?.closest<HTMLElement>('.pf-browser[data-fullscreen=true]');
  return <>
    {[...retained, folder].map(path => <div className="project-browser-folder" key={path}
      hidden={path !== folder} onKeyDownCapture={dismiss}>
      <ProjectBrowserWithPreview ref={path === folder ? browser : undefined} client={client} cwd={path}
        connected={connected} t={displayText} active={active && path === folder}
        treeOptions={load ? { chooseFolder: setTrigger } : undefined}
        onClose={props.onClose} host={props.host} />
    </div>)}
    {trigger && load && active && connected &&
    <ConfigProvider getPopupContainer={fullscreen ? () => fullscreen : undefined}>
      <ProjectExplorer title={t('client.composer.changeFolder')} cwd={folder} load={load} mutate={client.mutate}
        projects={[cwd, ...retained].map(directoryProject)} t={t} locale={getLocale()} close={close}
        choose={project => { close(); select(project.cwd); }} />
    </ConfigProvider>}
  </>;
}
