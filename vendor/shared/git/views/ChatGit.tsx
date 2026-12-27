import { useContext, useState } from 'react';
import { WorkspaceDrawerContext } from '../../chat/workspaceDrawer';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import type { GitClient } from '../../remote-chat/gitTypes';
import { enqueueGitPatch } from '../../downloads/gitPatch';
import { ChatDetailsWorkspace } from '../../remote-chat/views/ChatDetailsWorkspace';
import { GitDrawer } from './GitDrawer';
import { GitPanelContent, useGitPanelModel } from './GitPanel';

interface Props {
  client: GitClient; cwd: string; connected: boolean; active: boolean; onClose: () => void;
  desktopDiffs?: boolean;
  onHide?: () => void;
}

export function ChatGit(props: Props) {
  const workspace = useContext(WorkspaceDrawerContext);
  const desktop = useDesktopLayout();
  const shared = Boolean(workspace && (desktop || props.desktopDiffs));
  const [visible, setVisible] = useState(false);
  const model = useGitPanelModel({ ...props, active: props.active && visible });
  return <GitDrawer {...props} onVisibilityChange={setVisible}>
    {active => {
      const content = <GitPanelContent {...props} {...model}
        active={active} desktopDiffs={shared || props.desktopDiffs}
        onPatch={commit => enqueueGitPatch(props.client, commit.repository ?? props.cwd, commit.hash)} />;
      return shared ? content : <ChatDetailsWorkspace selected={props.cwd} active={active}
        enabled={Boolean(props.desktopDiffs)}>{content}</ChatDetailsWorkspace>;
    }}
  </GitDrawer>;
}
