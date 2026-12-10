import { lazy, Suspense, useContext, useEffect, useId, useMemo } from 'react';
import { Drawer } from 'antd';
import { WorkspaceDrawerContext } from '../../chat/workspaceDrawer';
import { ProjectBrowserDrawer } from '../../project-browser/views/ProjectBrowserDrawer';
import { browserHost } from '../../project-browser/views/browserHost';
import { displayText } from '../../localization/uiText';
import type { TerminalFiles } from '../pathFiles';
import type { useTerminalPath } from '../useTerminalPath';

const Browser = lazy(() => import('../../project-browser/views/ProjectBrowserWithPreview'));

export function TerminalPathBrowser({ files, navigation, active, mobile }: {
  files: TerminalFiles; navigation: ReturnType<typeof useTerminalPath>; active: boolean; mobile: boolean;
}) {
  const workspace = useContext(WorkspaceDrawerContext);
  const scope = useId();
  const host = useMemo(() => files.host ?? browserHost(files.browser), [files.host, files.browser]);
  const open = workspace?.tabs.open;
  useEffect(() => {
    if (!mobile && navigation.directory) open?.(`${scope}:files:${navigation.directory}`);
  }, [mobile, navigation.directory, navigation.opened, open, scope]);
  return <>{navigation.directories.map(cwd => mobile || !workspace
    ? <Drawer key={cwd} open={active && navigation.directory === cwd} placement="bottom" height="100%"
      title={displayText('client.projectBrowser.browseFiles')} onClose={navigation.close}
      closable={{ 'aria-label': displayText('client.projectBrowser.close'), placement: 'end' }}
      styles={{ body: { padding: 0 } }}>
      <Suspense fallback={null}><Browser client={files.browser} cwd={cwd} connected active={active}
        host={host} t={displayText} onClose={navigation.close} /></Suspense>
    </Drawer>
    : <ProjectBrowserDrawer key={cwd} client={files.browser} cwd={cwd} connected active={active}
      tabId={`${scope}:files:${cwd}`} host={host} onClose={navigation.close} />)}</>;
}
