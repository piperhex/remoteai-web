import { Input, Popover, Tooltip, type InputRef } from 'antd';
import { Check, ChevronDown, Cloud, GitBranch, Plus, RefreshCw, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { remoteErrorText } from '../localization/errors';
import { uiText } from '../localization/uiText';
import { branchKey, branchOption, checkoutRequest, currentBranch, type BranchChoice, type GitStatus }
  from '../remote-chat/gitWorkspace';
import type { useGitWorkspace } from './useGitWorkspace';
import { WorkspaceCreateDialog } from './WorkspaceCreateDialog';
import styles from './WorkspacePicker.module.less';

interface Props {
  git: ReturnType<typeof useGitWorkspace>;
  cwd: string;
  disabled: boolean;
  projectRunning?: boolean;
  className?: string;
}

function BranchOption({ item, status, locked, choose }: {
  item: BranchChoice; status: GitStatus; locked: boolean; choose: (item: BranchChoice) => void;
}) {
  const { selected, disabled, destination } = branchOption(item, status);
  const remote = 'reference' in item;
  return <button type="button" role="menuitemradio" aria-checked={selected} className={styles.option}
    disabled={locked || disabled} onClick={() => choose(item)}>
    {remote ? <Cloud size={17} /> : <GitBranch size={17} />}
    <span>{item.name}
      {remote && <small>{uiText(destination)}{' · '}{item.localBranch}</small>}
      {selected && <small>{uiText('client.workspaceActions.uncommitted')}{status.changedFiles}
        {' '}{uiText('client.chat.files.2d4a2a')}</small>}
      {item.occupied && <small>{uiText('client.workspaceActions.alreadyOpenInAnotherWorktree')}</small>}
    </span>
    {selected && <Check size={17} className={styles.check} />}
  </button>;
}

function BranchList({ status, query, locked, choose }: {
  status: GitStatus; query: string; locked: boolean; choose: (item: BranchChoice) => void;
}) {
  const normalized = query.trim().toLowerCase();
  const matches = (item: BranchChoice) => item.name.toLowerCase().includes(normalized)
    || ('reference' in item && item.localBranch.toLowerCase().includes(normalized));
  const local = status.branches.filter(matches);
  const remote = status.remoteBranches?.filter(matches) ?? [];
  const render = (item: BranchChoice) => <BranchOption key={branchKey(item)} item={item}
    status={status} locked={locked} choose={choose} />;
  return <div className={styles.list} role="menu" aria-label={uiText('client.workspaceActions.gitBranch')}>
    {local.length > 0 && <div className={styles.section}>{uiText('client.gitSync.sourceBranch')}</div>}
    {local.map(render)}
    {remote.length > 0 && <div className={styles.section}>{uiText('client.gitSync.targetBranch')}</div>}
    {remote.map(render)}
    {!local.length && !remote.length && <p className={styles.caption}>{uiText(normalized
      ? 'client.workspaceActions.noMatchingBranches' : 'client.workspaceActions.noBranchesYet')}</p>}
  </div>;
}

export function BranchPicker({ git, cwd, disabled, projectRunning, className }: Props) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<InputRef>(null);
  const blocked = !!projectRunning || disabled;
  const locked = blocked || git.busy || git.loading;
  const label = git.status?.branch ?? uiText(git.status ? 'client.git.detachedHead' : 'client.workspaceActions.gitBranch');
  useEffect(() => {
    if (blocked && !git.busy) { setOpen(false); setCreating(false); }
  }, [blocked, git.busy]);
  const toggle = (visible: boolean) => {
    if (visible && (blocked || git.busy)) return;
    setOpen(visible);
    if (visible) { setQuery(''); void git.refresh('branches'); }
  };
  const choose = async (item: BranchChoice) => {
    if (locked || item.occupied || !git.status || currentBranch(item, git.status)) return;
    if (await git.run(checkoutRequest(cwd, item))) setOpen(false);
  };
  const panel = <div className={styles.panel} onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); toggle(false); trigger.current?.focus(); }
  }}>
    <div className={styles.search}>
      <Input ref={search} prefix={<Search size={16} />} variant="borderless"
        aria-label={uiText('client.git.searchBranches')} placeholder={uiText('client.git.searchBranches')}
        value={query} onChange={event => setQuery(event.target.value)} />
      {git.status?.remoteBranches && <Tooltip title={uiText('client.git.fetchAllRemotesWithoutChangingLocalFiles')}>
        <button type="button" className={styles.fetch} disabled={locked} aria-label={uiText('client.git.fetch')}
          onClick={() => void git.run({ operation: 'fetch', cwd })}><RefreshCw size={15} /></button>
      </Tooltip>}
    </div>
    {git.loading ? <div className={styles.caption} role="status">{uiText('client.workspaceActions.loadingBranches')}</div>
      : git.status && <BranchList status={git.status} query={query} locked={locked} choose={choose} />}
    {git.error && <p role="alert" className={styles.notice}>{remoteErrorText(git.error)}</p>}
    <button type="button" className={`${styles.option} ${styles.create}`} disabled={locked || !git.status}
      onClick={() => { setOpen(false); setCreating(true); }}>
      <Plus size={18} />{uiText('client.workspaceActions.createAndSwitchToANewBranch')}
    </button>
  </div>;
  return <>
    <Popover trigger="click" placement="topLeft" arrow={false} align={{ overflow: { shiftX: true } }}
      open={open && (!blocked || git.busy)} onOpenChange={toggle} content={panel}
      afterOpenChange={visible => { if (visible) search.current?.focus(); }}
      styles={{ root: { maxWidth: 400 }, body: { padding: 6, borderRadius: 18 } }}>
      <button ref={trigger} type="button" className={className ?? styles.trigger} disabled={blocked || git.busy}
        aria-label={uiText('client.workspaceActions.switchGitBranch')} aria-haspopup="menu" aria-expanded={open}
        title={projectRunning ? uiText('client.chatReliability.thisFolderIsBusyWaitForTheCurrentTaskOr') : label}>
        <GitBranch size={16} aria-hidden="true" /><span>{label}</span>
        {!projectRunning && <ChevronDown size={13} aria-hidden="true" />}
      </button>
    </Popover>
    {creating && <WorkspaceCreateDialog git={git} cwd={cwd} disabled={blocked} close={() => setCreating(false)} />}
  </>;
}
