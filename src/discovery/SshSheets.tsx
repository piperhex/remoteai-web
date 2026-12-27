import { useEffect, useRef, type ReactNode } from 'react';
import { Monitor } from 'lucide-react';
import { Spin } from 'antd';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { displayError, t, useLanguage } from '../../../../shared/localization/browserClient';
import { ComputerIdentity } from '../../../../shared/remote-chat/ComputerIdentity';
import { ComputerSearchBar } from '../../../../shared/remote-chat/ComputerSearchBar';
import { computerDetails } from '../../../../shared/remote-chat/devices';
import { useChatSurfaceTheme } from '../../../../shared/remote-chat/views/useChatSurfaceTheme';
import type { SshDevicePickerState, SshMenuAction } from '../../../../shared/terminal/useSshDiscovery';
import { useSshProfiles } from '../../../../shared/terminal/useSshProfiles';
import { sshLabel, type SshProfileStore } from '../../../../shared/terminal/sshProfiles';
import './sshDevicePicker.less';

function SshSheet({ title, subtitle, close, className, children }: {
  title: string; subtitle?: string; close: () => void; className: string; children: ReactNode;
}) {
  const theme = useChatSurfaceTheme();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    list.current?.focus({ preventScroll: true });
    return () => { if (previous instanceof HTMLElement) previous.focus({ preventScroll: true }); };
  }, []);
  return <AdaptiveSheet open presentation="bottom" className={`ssh-discovery-sheet ${className}`} style={theme}
    title={title} subtitle={subtitle} onClose={close}>
    <div className="ssh-device-body" role="dialog" aria-modal="true" aria-label={title} ref={list} tabIndex={-1}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}>
      {children}
    </div>
  </AdaptiveSheet>;
}

export function SshProfilePicker({ store, choose, close }: {
  store: SshProfileStore; choose: (action: SshMenuAction) => void; close: () => void;
}) {
  useLanguage();
  const { profiles, refresh, loading, error } = useSshProfiles(store, false);
  return <SshSheet className="ssh-profile-picker" title={t('client.ssh.savedConnections')} close={close}>
    <div className="discovery-ssh-menu-list">
      <div>
        <button type="button" onClick={() => choose('new')}>{t('client.ssh.new')}</button>
        <button type="button" disabled={loading} onClick={() => void refresh()}>{t('client.ssh.refresh')}</button>
      </div>
      {loading && <Spin />}
      {!!error && <p role="alert">{displayError(error)}</p>}
      {profiles.map(item => <button key={item.id} type="button" disabled={loading || !!error}
        onClick={() => choose(item)}>{item.name || sshLabel(item)}</button>)}
      {!loading && !error && !profiles.length && <p>{t('client.ssh.noSavedConnections')}</p>}
      <button type="button" onClick={() => choose('settings')}>{t('client.ssh.manage')}</button>
    </div>
  </SshSheet>;
}

export function SshDevicePicker({ picker }: { picker: SshDevicePickerState }) {
  useLanguage();
  const { profile, query, search, refresh, pending, matches, select, close } = picker;
  const error = picker.error || refresh.error;
  return <SshSheet className="ssh-device-picker" title={t('client.wifiDebug.choose')}
    subtitle={profile.name || sshLabel(profile)} close={close}>
    <ComputerSearchBar query={query} onQueryChange={search} searchLabel={t('client.workspaceSettings.searchComputers')}
      refreshLabel={t('client.app.refreshDeviceList')} refresh={{ ...refresh, error: refresh.error ?? '' }} />
    <div className="ssh-device-list">
      {!!error && <p role="alert">{displayError(error)}</p>}
      {pending && <p role="status"><Spin size="small" />{t('client.workspaceActions.connectingToTheComputer')}</p>}
      {matches.map(device => {
        const selected = device.deviceId === pending?.deviceId;
        const status = t(device.online ? 'client.chat.online' : 'client.chat.offline');
        return <button key={device.deviceId} type="button" aria-label={`${device.name} ${status}`}
          aria-description={computerDetails(device) || undefined}
          disabled={selected || !device.online} aria-busy={selected} data-online={device.online}
          onClick={() => select(device)}>
          <Monitor size={20} aria-hidden />
          <ComputerIdentity name={<strong>{device.name}</strong>} device={device} />
          <span className="ssh-device-presence">{status}</span>
        </button>;
      })}
      {!matches.length && <p>{t(query.trim() ? 'client.workspaceSettings.noMatchingComputers'
        : 'client.app.signInWithTheSameAccountOnYourComputerTo')}</p>}
    </div>
  </SshSheet>;
}
