import { useRef, useState } from 'react';
import { ChevronRight, Pencil, Plus, SquareTerminal } from 'lucide-react';
import { Button } from 'antd';
import type { GuiToolsClient } from '../../../../shared/remote-chat/guiTools';
import { sshLabel } from '../../../../shared/terminal/sshProfiles';
import { SshIcon } from '../../../../shared/terminal/SshIcon';
import { SshProfileMenu } from '../../../../shared/terminal/SshProfileRow';
import { useSshDiscovery, useSshDiscoveryTerminal, type MobileSshDirectory, type SshMenuAction, type SshTerminalHost }
  from '../../../../shared/terminal/useSshDiscovery';
import { SshQuickConnectDialog } from '../../../../shared/terminal/SshQuickConnectDialog';
import { SshConnectionDialog } from '../../../../shared/terminal/SshConnectionDialog';
import { displayError, t, useLanguage } from '../../../../shared/localization/browserClient';
import { ChatTerminal } from '../chat/ChatTerminal';
import { SshDevicePicker, SshProfilePicker } from './SshSheets';
import { DiscoveryBackButton } from './DiscoveryPage';
import { useMobilePageThemeColor } from '../theme/useMobilePageThemeColor';
import './ssh.css';

interface PageProps { directory: MobileSshDirectory; onBack: () => void }
type Client = GuiToolsClient['terminal'];

export function SshPage({ client, ...props }: PageProps & { client?: Client }) {
  // Refreshing an empty directory may replace the current chat. Keep the account's picker mounted.
  const previous = useRef(client);
  if (client) previous.current = client;
  return previous.current && <SavedConnections client={previous.current} {...props} />;
}

function SavedConnections({ client, directory, onBack }: PageProps & { client: Client }) {
  useLanguage();
  useMobilePageThemeColor('#ededed');
  const { saved, picker, choose, menuAction, close, terminals, editor, edit, closeEditor } =
    useSshDiscovery(client, directory);
  return <section className="discovery-ssh-page" aria-label={t('client.discovery.ssh')}>
    <header className="discovery-ssh-header">
      <DiscoveryBackButton onBack={onBack} />
      <h1>{t('client.discovery.ssh')}</h1>
      <button type="button" className="discovery-ssh-create" onClick={() => edit()}>
        <Plus size={20} aria-hidden="true" /><span>{t('client.ssh.createAction')}</span>
      </button>
    </header>
    <div className="discovery-ssh-content">
      <div className="discovery-ssh-section"><span>{t('client.ssh.savedConnections')}</span>
        <Button aria-label={t('client.ssh.refresh')} loading={saved.loading}
          onClick={() => void saved.refresh()}>{t('client.ssh.refresh')}</Button></div>
      {terminals.map(host => <HostTerminal key={host.device.deviceId} host={host} choose={menuAction} close={close} />)}
      {!directory.devices.some(device => device.online)
        && <p className="discovery-ssh-hint">{t('client.discovery.sshComputerHint')}</p>}
      {!!saved.error && <p role="alert" className="chat-error">{displayError(saved.error)}</p>}
      {saved.profiles.map(item => <div key={item.id} className="discovery-ssh-card">
        <SshProfileMenu profile={item} mobile disabled={saved.loading || !!saved.error}>
          <button type="button" className="discovery-ssh-connection" aria-haspopup="dialog"
            disabled={saved.loading || !!saved.error} onClick={() => choose(item)}>
            <SshIcon size={24} aria-hidden="true" /><span><strong>{item.name || sshLabel(item)}</strong>
              {!!item.name && <small>{sshLabel(item)}</small>}</span><ChevronRight size={20} aria-hidden="true" />
          </button>
        </SshProfileMenu>
        <button type="button" className="discovery-ssh-edit"
          aria-label={t('client.ssh.editConnection', { name: item.name || sshLabel(item) })}
          disabled={saved.loading || !!saved.error} onClick={() => edit(item)}><Pencil size={20} aria-hidden /></button>
      </div>)}
      {!saved.loading && !saved.error && !saved.profiles.length && <div className="discovery-ssh-empty">
        <strong>{t('client.ssh.noSavedConnections')}</strong><p>{t('client.ssh.emptyConnectionsHint')}</p>
      </div>}
    </div>
    {picker && <SshDevicePicker picker={picker} />}
    {editor && <SshConnectionDialog settingsOnly api={client.ssh} initial={editor.profile} projectCwd=""
      connected={closeEditor} dispose={client.close} close={closeEditor} changed={() => { void saved.refresh(); }} />}
  </section>;
}

function HostTerminal({ host, choose, close }: {
  host: SshTerminalHost; choose: (action: SshMenuAction) => void; close: () => void;
}) {
  const panel = useSshDiscoveryTerminal(host);
  const [menu, setMenu] = useState(false);
  const { client, cwd, ready, device } = host;
  const { profile } = panel;
  return <>
    {panel.tabs.length > 0 && <button type="button" className="discovery-ssh-terminal" onClick={panel.toggle}>
      <SquareTerminal size={20} /><span>{t('client.projectBrowser.terminal')}</span>
      <strong>{device.name}</strong><ChevronRight size={18} />
    </button>}
    <ChatTerminal client={client} cwd={cwd} active connected={ready} hideTrigger panel={panel}
      deviceName={device.name} openSshMenu={() => setMenu(true)} />
    {menu && panel.open && <SshProfilePicker store={client.ssh.profiles} close={() => setMenu(false)}
      choose={value => { setMenu(false); panel.hide(); choose(value); }} />}
    {profile && <SshQuickConnectDialog key={profile.id} api={client.ssh} profile={profile} projectCwd={cwd}
      connected={panel.adopt} dispose={client.close} close={close} />}
  </>;
}
