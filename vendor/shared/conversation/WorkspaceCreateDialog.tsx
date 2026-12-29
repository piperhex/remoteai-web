import { Input, Modal } from 'antd';
import { useState } from 'react';
import { remoteErrorText } from '../localization/errors';
import { uiText } from '../localization/uiText';
import type { useGitWorkspace } from './useGitWorkspace';
import styles from './WorkspacePicker.module.less';

const MAX_BRANCH_LENGTH = 200;

export function WorkspaceCreateDialog({ cwd, git, disabled, worktreeLabel, close }: {
  cwd: string; git: ReturnType<typeof useGitWorkspace>; disabled: boolean; worktreeLabel?: string; close: () => void;
}) {
  const [name, setName] = useState('');
  const branch = name.trim();
  const locked = disabled || git.busy || git.loading || !branch;
  const create = async () => {
    if (locked) return;
    const created = worktreeLabel
      ? await git.run({ operation: 'createWorktree', cwd, branch })
      : await git.run({ operation: 'switch', cwd, branch, create: true });
    if (created) close();
  };
  return <Modal open centered width={400} title={worktreeLabel ?? uiText('client.workspaceActions.createBranch')}
    okText={uiText(worktreeLabel ? 'client.workspaceActions.createWorktree' : 'client.workspaceActions.createAndSwitch')}
    cancelText={uiText('client.accounts.cancel')} confirmLoading={git.busy} okButtonProps={{ disabled: locked }}
    cancelButtonProps={{ disabled: git.busy }} closable={!git.busy} maskClosable={!git.busy} keyboard={!git.busy}
    onCancel={close} onOk={() => void create()}>
    {worktreeLabel && <p>
      {uiText('client.workspaceActions.newConversationsWillUseASeparateWorktreeUncommittedChangesStay')}
    </p>}
    <Input autoFocus aria-label={uiText('client.workspaceActions.newBranchName')}
      placeholder={uiText('client.workspaceActions.newBranchNameSuchAsFeatureLogin')} value={name}
      maxLength={MAX_BRANCH_LENGTH} disabled={git.busy} onChange={event => setName(event.target.value)}
      onPressEnter={() => void create()} />
    {git.error && <p role="alert" className={styles.notice}>{remoteErrorText(git.error)}</p>}
  </Modal>;
}
