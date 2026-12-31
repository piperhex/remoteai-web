import { useState } from 'react';
import { Popover } from 'antd';
import { Check, GitFork, Laptop } from 'lucide-react';
import { uiText } from '../localization/uiText';
import { remoteErrorText } from '../localization/errors';
import { isDesktopApp } from '../platform/localBackend';
import { useGitWorkspace } from './useGitWorkspace';
import type { GitWorkspaceClient } from './gitApi';
import { BranchPicker } from './BranchPicker';
import { WorkspaceCreateDialog } from './WorkspaceCreateDialog';
import styles from './WorkspacePicker.module.less';

export function WorkspacePicker({ cwd, disabled, onChange, onBusyChange, request, enabled = true, remote = false,
  projectRunning, localLabel = isDesktopApp ? uiText('client.git.local') : uiText('client.conversation.remoteAiHost') }: {
  cwd: string; disabled: boolean; onChange: (cwd: string) => void; onBusyChange: (busy: boolean) => void;
  localLabel?: string; request?: GitWorkspaceClient; enabled?: boolean; remote?: boolean; projectRunning?: boolean;
}) {
  const git = useGitWorkspace({ cwd, onChange, onBusyChange, request, enabled });
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const locked = disabled || git.busy || git.loading;
  const worktreeLabel = uiText(remote ? 'client.workspaceActions.remoteWorktree' : 'client.workspaceActions.localWorktree');
  const createWorktreeLabel = uiText(remote
    ? 'client.workspaceActions.newRemoteWorktree' : 'client.workspaceActions.newLocalWorktree');
  const locationLabel = git.status?.isWorktree ? worktreeLabel : localLabel;
  const computerLabel = uiText(remote ? 'client.workspaceActions.remoteComputer' : 'client.git.local');
  const alternatives = git.status?.worktrees?.filter(item => !item.current && !item.prunable) ?? [];
  const locationPanel = <div className={styles.panel} onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); }
  }}>
    <div className={styles.caption}>{uiText('client.workspaceActions.workLocation')}</div>
    <div className={styles.option}><Laptop size={18} />
      <span>{git.status?.isWorktree ? worktreeLabel : computerLabel}<small>{cwd}</small></span>
      <Check size={17} /></div>
    {alternatives.length > 0 && <div className={styles.list} role="group"
      aria-label={uiText('client.gitExtras.treeList')}>
      {alternatives.map(tree => <button type="button" key={tree.path} className={styles.option}
        disabled={locked} onClick={() => { setOpen(false); onChange(tree.path); }}>
        <GitFork size={17} /><span>{tree.branch ?? tree.head.slice(0, 10)}<small>{tree.path}</small></span>
      </button>)}
    </div>}
    <button type="button" className={styles.option} disabled={locked || !git.status}
      onClick={() => { setOpen(false); setCreating(true); }}>
      <GitFork size={18} /><span>{createWorktreeLabel}</span></button>
    <p className={styles.caption}>
      {uiText('client.workspaceActions.createASeparateCopyFromTheCurrentCommitForParallel')}</p>
    {git.error && <p role="alert" className={styles.notice}>{remoteErrorText(git.error)}</p>}
  </div>;
  return <>
    <Popover trigger="click" placement="topLeft" arrow={false} align={{ overflow: { shiftX: true, adjustY: true } }}
      open={open && !disabled} content={locationPanel}
      onOpenChange={visible => { setOpen(visible); if (visible) void git.refresh('worktrees'); }}
      styles={{ root: { maxWidth: 400 }, body: { padding: 6, borderRadius: 18 } }}>
      <button type="button" className={styles.trigger} disabled={disabled || git.busy}
        aria-label={uiText('client.workspaceActions.workLocation')} aria-haspopup="menu" aria-expanded={open}>
        <Laptop size={16} /><span>{locationLabel}</span>
      </button>
    </Popover>
    {cwd && <BranchPicker git={git} cwd={cwd} disabled={disabled || !enabled} projectRunning={projectRunning} />}
    {creating && <WorkspaceCreateDialog cwd={cwd} git={git} disabled={disabled} worktreeLabel={createWorktreeLabel}
      close={() => setCreating(false)} />}
  </>;
}
