import { Check, ChevronDown, Cloud, GitBranch, RefreshCw } from 'lucide-react';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { displayError, t } from '../../localization/browserClient';
import { useProjectBranch, type ProjectBranchProps } from '../client/useProjectBranch';
import './projectBranch.less';

export function ChatProjectBranch(props: ProjectBranchProps) {
  const picker = useProjectBranch(props);
  if (!picker.status && !picker.open) return null;
  const title = t('client.git.switchBranch');
  const current = picker.status?.branch ?? t('client.git.detachedHead');
  const option = ({ item, key, disabled, selected, destination, choose }: typeof picker.local[number]) =>
    <button key={key} type="button" className="chat-project-option" disabled={disabled}
      aria-pressed={selected} title={item.name} onClick={choose}>
      {'reference' in item ? <Cloud size={18} /> : <GitBranch size={18} />}
      <span><strong>{item.name}</strong>
        {'reference' in item && <small>{t(destination)}{' · '}{item.localBranch}</small>}
        {item.occupied && <small>{t('client.git.usedByAnotherWorktree')}</small>}
      </span>
      {selected && <Check size={18} />}
    </button>;
  const fetch = picker.fetch && <button type="button" className="chat-branch-fetch" disabled={picker.disabled}
    aria-label={t('client.git.fetch')} onClick={picker.fetch}><RefreshCw size={18} /></button>;
  return <>
    {picker.status && <button type="button" className="chat-project-trigger chat-project-branch"
      title={props.projectRunning ? t('client.chatReliability.thisFolderIsBusyWaitForTheCurrentTaskOr') : current}
      aria-label={`${title} · ${current}`} aria-haspopup="dialog" aria-expanded={picker.open}
      disabled={picker.disabled} onClick={picker.show}>
      <GitBranch size={16} /><span>{current}</span><ChevronDown size={14} />
    </button>}
    {picker.open && <AdaptiveSheet open title={title} presentation="bottom" titleAction={fetch}
      className="chat-project-branch-sheet" onClose={picker.close}>
      {picker.error && <p role="alert" className="chat-error">{displayError(picker.error)}</p>}
      {picker.fetch && picker.local.length > 0 && <h3>{t('client.gitSync.sourceBranch')}</h3>}
      {picker.local.map(option)}
      {picker.remote.length > 0 && <h3>{t('client.gitSync.targetBranch')}</h3>}
      {picker.remote.map(option)}
      {picker.status && !picker.local.length && !picker.remote.length && <p>{t('client.workspaceActions.noBranchesYet')}</p>}
    </AdaptiveSheet>}
  </>;
}
