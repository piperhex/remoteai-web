import type { ReactElement } from 'react';
import { Check, ChevronRight, MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { SshIcon } from './SshIcon';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { useDiscoveryReference } from '../chat/DiscoveryReferences';
import { sshReference } from '../conversation/sshReferences';
import { displayText as t } from '../localization/messages';
import { sshLabel, type SshProfile } from './sshProfiles';

export type SshProfileAction = (action: 'edit' | 'remove', profile: SshProfile) => void;
export type SshProfilePicker = (profile: SshProfile, trigger: ReactElement) => ReactElement;

export function SshProfileMenu({ profile, onAction, children, mobile, disabled, onMenuChange }: {
  profile: SshProfile; children: ReactElement; onAction?: SshProfileAction; mobile?: boolean; disabled?: boolean;
  onMenuChange?: (open: boolean) => void;
}) {
  const reference = useDiscoveryReference('ssh', sshReference);
  const items = [
    ...reference.actions(profile).map(({ run, ...item }) => ({
      ...item, icon: <MessageSquare size={mobile ? 18 : 15} />, onClick: run,
    })),
    ...onAction ? [
      { key: 'edit', icon: <Pencil size={15} />, label: t('client.chat.edit.051836'),
        onClick: () => onAction('edit', profile) },
      { key: 'remove', icon: <Trash2 size={15} />, label: t('client.ssh.removeSaved'), danger: true,
        onClick: () => onAction('remove', profile) },
    ] : [],
  ];
  if (!items.length || disabled) return children;
  return <ThreadContextMenu menu={{ items }} onOpenChange={onMenuChange} overlayClassName={mobile
    ? 'notes-file-menu notes-mobile-menu' : 'notes-file-menu'}>{children}</ThreadContextMenu>;
}

export function SshProfileRow({ profile, selected, disabled, choose, onAction, renderPicker, onMenuChange }: {
  profile: SshProfile; selected: boolean; disabled: boolean;
  choose: (profile: SshProfile) => void; onAction?: SshProfileAction; renderPicker?: SshProfilePicker;
  onMenuChange?: (open: boolean) => void;
}) {
  const card = <button type="button" className="ssh-profile-card" aria-pressed={renderPicker ? undefined : selected}
    aria-haspopup={onAction ? 'menu' : undefined} aria-disabled={disabled}
    disabled={disabled && !onAction} onClick={() => { if (!disabled && !renderPicker) choose(profile); }}>
    <span className="ssh-profile-icon"><SshIcon size={17} aria-hidden /></span>
    <span className="ssh-profile-copy"><strong>{profile.name || profile.host}</strong>
      <small>{sshLabel(profile)}</small></span>
    {renderPicker ? <ChevronRight size={15} className="sshw-profile-arrow" aria-hidden />
      : selected && <Check size={14} className="ssh-profile-check" aria-hidden />}
  </button>;
  const trigger = renderPicker?.(profile, card) ?? card;
  return <SshProfileMenu profile={profile} onAction={onAction} disabled={disabled && !onAction}
    onMenuChange={onMenuChange}>
    <div>{trigger}</div>
  </SshProfileMenu>;
}
