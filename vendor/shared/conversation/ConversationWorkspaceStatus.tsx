import { Tooltip } from 'antd';
import { GitBranch, GitFork } from 'lucide-react';
import { uiText } from '../localization/uiText';
import { useConversationWorkspace } from '../chat/useConversationWorkspace';
import { gitApi, type GitWorkspaceClient } from './gitApi';
import { folderName } from './projectCatalog';
import { BranchPicker } from './BranchPicker';
import styles from './ConversationWorkspaceStatus.module.less';

const tooltip = { root: { maxWidth: 'min(400px, calc(100vw - 24px))' }, body: { overflowWrap: 'anywhere' } } as const;

export function ConversationWorkspaceStatus({ cwd, enabled, request = gitApi.request, onBusyChange, disabled = false,
  projectRunning }: {
  cwd: string; enabled: boolean; request?: GitWorkspaceClient; disabled?: boolean;
  projectRunning?: boolean; onBusyChange?: (busy: boolean) => void;
}) {
  const git = useConversationWorkspace({ cwd, enabled, request, onBusyChange });
  const status = enabled ? git.status : undefined;
  if (!cwd) return null;
  const unavailable = git.loading ? uiText('client.conversationWorkspace.loading')
    : uiText('client.conversationWorkspace.unavailable');
  const worktree = status ? (status.isWorktree
    ? uiText('client.conversationWorkspace.linkedWorktree', { name: folderName(status.cwd) })
    : uiText('client.conversationWorkspace.mainWorktree')) : unavailable;
  const branch = status ? status.branch ?? uiText('client.git.detachedHead') : unavailable;
  const treeLabel = uiText('client.conversationWorkspace.currentWorktree');
  const branchLabel = uiText('client.git.currentBranch');
  const interactive = !!status && !!onBusyChange;
  const blocked = !interactive || disabled || projectRunning;
  const hint = projectRunning && status ? uiText('client.chatReliability.thisFolderIsBusyWaitForTheCurrentTaskOr')
    : <>{branchLabel}<br />{branch}</>;
  return <div className={styles.status} data-conversation-workspace>
    <Tooltip trigger={['hover', 'focus']} title={<>{treeLabel}<br />{cwd}</>} styles={tooltip}>
      <span className={styles.item} role="group" aria-label={treeLabel} tabIndex={0}>
        <GitFork size={15} aria-hidden="true" /><span>{worktree}</span>
      </span>
    </Tooltip>
    <Tooltip trigger={['hover', 'focus']} title={blocked ? hint : null} styles={tooltip}>
      <span className={styles.branch} role="group" aria-label={branchLabel} tabIndex={blocked ? 0 : undefined}>
        {interactive ? <BranchPicker cwd={cwd} git={git} disabled={disabled} projectRunning={projectRunning}
          className={styles.item} /> : <span className={styles.item}>
          <GitBranch size={15} aria-hidden="true" /><span>{branch}</span>
        </span>}
      </span>
    </Tooltip>
  </div>;
}
