import { lazy, Suspense, useEffect, useState } from 'react';
import { Button, Modal, Spin, Tabs, Tooltip } from 'antd';
import { resources as desktopText } from '@remoteai/i18n/desktop';
import { Settings2 } from 'lucide-react';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import { uiText } from '../localization/uiText';
import { GuiAppearanceSettings } from './GuiAppearanceSettings';
import { GuiMessageSettings } from './GuiMessageSettings';
import { ProxyTransportSettings } from './ProxyTransportSettings';
import { P2pSettingsPanel } from './P2pSettingsPanel';
import { AgentHubHomeSettings } from './AgentHubHomeSettings';
import { ImageAccountSettings } from './ImageAccountSettings';
import { RemoteAutoSwitchSettings } from './RemoteAutoSwitchSettings';
import type { GuiSettingsClient } from '../remote-chat/guiSettings';
import styles from './GuiChatSettingsButton.module.less';

const CodexConfigEditor = lazy(() => import('../codex-config/CodexConfigEditor')
  .then(module => ({ default: module.CodexConfigEditor })));

export function GuiChatSettingsButton({ active, settings, textOnly }: {
  active: boolean; settings: GuiSettingsClient; textOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('messages');
  const language = useGuiLanguage();
  const configuring = tab === 'codexConfig';
  const p2p = tab === 'p2p';
  // Keep tab targets in place as larger text would otherwise scroll the strip between focus and click.
  const panelWidth = configuring || tab === 'accounts' ? '1060px' : p2p ? '820px' : 'max(600px, 38em)';
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const title = uiText('client.workspaceSettings.codexGuiSettings');
  return <>
    <Tooltip title={title} styles={{ root: { maxWidth: 400 } }}>
      <Button type="text" icon={<Settings2 size={16} />} aria-label={title} onClick={() => setOpen(true)} />
    </Tooltip>
    <Modal open={open && active} title={title} onCancel={() => setOpen(false)} footer={null} destroyOnHidden
      width={`min(${panelWidth}, calc(100vw - 48px))`} centered
      className={configuring || p2p ? styles.configDialog : undefined}
      classNames={p2p ? { content: styles.p2pContent } : undefined}>
      <Tabs tabBarGutter={20} activeKey={tab} onChange={setTab} items={[
        { key: 'messages', label: uiText('client.messageQueue.settings'), children: <GuiMessageSettings /> },
        { key: 'proxy', label: uiText('client.proxyWebSocket.tab'),
          children: open && active && tab === 'proxy' && <ProxyTransportSettings api={settings} /> },
        { key: 'images', label: uiText('client.imageGeneration.title'),
          children: open && <ImageAccountSettings api={settings.images} textOnly={textOnly} /> },
        { key: 'accounts', label: uiText('client.workspaceSettings.automaticAccountSwitching'),
          children: open && active && <RemoteAutoSwitchSettings client={settings} /> },
        { key: 'p2p', label: uiText('client.p2p.tab'),
          children: open && active && p2p && <P2pSettingsPanel remote={settings.p2p} /> },
        { key: 'home', label: uiText('client.agentHubHome.title'),
          children: open && <AgentHubHomeSettings client={settings.home} /> },
        { key: 'codexConfig', label: desktopText[language]['nav.codexConfig'],
          children: open && active && configuring && <Suspense fallback={<Spin />}>
            <CodexConfigEditor client={settings.codexConfig} />
          </Suspense> },
        { key: 'appearance', label: uiText('client.workspaceSettings.appearance.785d65'),
          children: <GuiAppearanceSettings /> },
      ]} />
    </Modal>
  </>;
}
