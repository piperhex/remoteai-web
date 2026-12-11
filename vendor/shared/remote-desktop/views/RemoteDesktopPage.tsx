import { useState } from 'react';
import { Alert, Button, message, Spin, Tabs, Tooltip } from 'antd';
import { Monitor, MonitorOff, RefreshCw, X } from 'lucide-react';
import type { ChatComputer } from '../../remote-chat/devices';
import { ComputerIdentity } from '../../remote-chat/ComputerIdentity';
import type { ComputerListRefresh } from '../../remote-chat/ComputerSearchBar';
import { displayError, t } from '../../localization/browserClient';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { isDesktopApp } from '../../platform/localBackend';
import { useViewActive } from '../../RetainedView';
import { ConnectedDesktop, type DesktopConnectionFactory } from './ConnectedDesktop';
import { AddDesktopMenu } from './AddDesktopMenu';
import { DirectoryComputerCard } from './DirectoryComputerCard';
import { usePageVisibility } from './usePageVisibility';
import type { DesktopDeviceActions } from '../deviceActions';
import type { LocalDesktopClipboard } from '../clipboard';
import './remoteDesktopPage.css';

interface Props {
  devices: ChatComputer[];
  directory: ComputerListRefresh;
  login?: () => void;
  connect: DesktopConnectionFactory;
  actions: DesktopDeviceActions | undefined;
  localClipboard?: LocalDesktopClipboard;
}

export function RemoteDesktopPage({ devices, directory, login, connect, actions, localClipboard }: Props) {
  const active = useViewActive();
  const desktopLayout = useDesktopLayout();
  const [workspace, setWorkspace] = useState<{ tabs: ChatComputer[]; selected?: string }>({ tabs: [] });
  const { tabs, selected } = workspace;
  const open = (device: ChatComputer) => setWorkspace(current => ({
    tabs: current.tabs.some(tab => tab.deviceId === device.deviceId) ? current.tabs : [...current.tabs, device],
    selected: device.deviceId,
  }));
  const close = (id: string) => setWorkspace(current => {
    const index = current.tabs.findIndex(tab => tab.deviceId === id);
    if (index < 0) return current;
    const remaining = current.tabs.filter(tab => tab.deviceId !== id);
    return { tabs: remaining, selected: current.selected === id
      ? (remaining[index] ?? remaining[index - 1])?.deviceId : current.selected };
  });
  const title = t('client.remoteDesktop.remoteDesktop');
  return <section className="rd-page" hidden={!active} aria-label={title}>
    {tabs.length ? <Tabs className="rd-computer-tabs" type="editable-card" hideAdd animated={false}
      locale={{ removeAriaLabel: t('client.projectBrowser.close') }}
      activeKey={selected} onChange={id => setWorkspace(current => ({ ...current, selected: id }))}
      onEdit={(id, action) => { if (action === 'remove' && typeof id === 'string') close(id); }}
      removeIcon={<X size={14} />} tabBarExtraContent={active && <AddDesktopMenu openDesktop={open}
        devices={devices.filter(device => !tabs.some(tab => tab.deviceId === device.deviceId))} />}
      items={tabs.map(tab => {
        const { deviceId } = tab;
        const device = devices.find(device => device.deviceId === deviceId) ?? tab;
        return { key: deviceId, icon: <Monitor size={15} />, label: <ComputerIdentity name={device.name} device={device} />,
          children: <ConnectedDesktop deviceId={deviceId} connect={connect} visible={active && selected === deviceId}
            allowDisplayWindows={isDesktopApp || desktopLayout} computerName={device.name}
            localClipboard={localClipboard} close={() => close(deviceId)} /> };
      })} /> : <>
      <header className="rd-page-header"><Monitor size={21} aria-hidden="true" /><h1>{title}</h1></header>
      <DesktopDirectory devices={devices} directory={directory} login={login} actions={actions} open={open} />
    </>}
  </section>;
}

type DirectoryProps = Pick<Props, 'devices' | 'directory' | 'login' | 'actions'> & {
  open: (device: ChatComputer) => void;
};

function DesktopDirectory({ devices, directory, login, actions, open }: DirectoryProps) {
  const refresh = t('client.app.refreshDeviceList');
  const active = useViewActive();
  const visible = usePageVisibility();
  const [notice, holder] = message.useMessage({ maxCount: 1 });
  return <div className="rd-page-directory">
    {holder}
    <div className="rd-page-directory-heading"><h2>{t('client.settings.chooseAComputer')}</h2>
      {!login && <Tooltip title={refresh}><Button aria-label={refresh} icon={<RefreshCw size={15} />}
        disabled={directory.loading} onClick={directory.refresh} /></Tooltip>}
    </div>
    {directory.error && <Alert type="warning" showIcon message={displayError(directory.error)} />}
    {devices.length > 0 && actions ? <div className="rd-device-list">
      {devices.map(device => <DirectoryComputerCard key={device.deviceId} device={device} active={active && visible}
        actions={actions} open={open} refresh={directory.refresh}
        notify={(text, failed) => void notice.open({ type: failed ? 'error' : 'success',
          content: <span className="rd-device-notice">{text}</span> })} />)}
    </div> : <div className="rd-device-empty">
      {directory.loading ? <Spin /> : <><MonitorOff size={28} aria-hidden="true" />
        <p>{t(login ? 'client.app.pleaseSignInFirst' : 'client.mappingHub.noDevices')}</p>
        {login && <Button type="primary" onClick={login}>{t('client.lounge.login')}</Button>}</>}
    </div>}
  </div>;
}
