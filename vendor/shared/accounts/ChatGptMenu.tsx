import { useEffect, useState, type ReactElement } from 'react';
import { Dropdown, type MenuProps } from 'antd';
import { Download } from 'lucide-react';
import { enqueueChatGptInstaller } from '../browser/downloads/websiteDownloads';
import { windowsInstaller, type InstallerArch } from '../downloads/chatGptInstaller';
import { uiText } from '../localization/uiText';

interface Props {
  children: ReactElement;
  owner: string;
  buildArch?: string;
  actions?: MenuProps['items'];
  notify: (message: string) => void;
}

export function ChatGptMenu({ children, owner, buildArch, actions = [], notify }: Props) {
  const [arch, setArch] = useState<Awaited<ReturnType<typeof windowsInstaller>>>(null);
  useEffect(() => {
    let active = true;
    void windowsInstaller(navigator, buildArch).then(value => { if (active) setArch(value); });
    return () => { active = false; };
  }, [buildArch]);

  const download = async (target: InstallerArch) => {
    try {
      await enqueueChatGptInstaller(owner, target);
      notify(uiText('client.downloads.browser.added'));
    } catch {
      notify(uiText('client.downloads.browser.failed'));
    }
  };
  const items = [...actions];
  if (arch) {
    const item = { key: 'download', icon: <Download size={15} />,
      label: uiText('client.downloads.download', { name: 'ChatGPT' }) };
    items.push(arch === 'choose' ? { ...item, children: [
      { key: 'x64', label: 'x64', onClick: () => void download('x64') },
      { key: 'arm64', label: 'ARM64', onClick: () => void download('arm64') },
    ] } : { ...item, onClick: () => void download(arch) });
  }
  return items.length ? <Dropdown trigger={['hover', 'click']} menu={{ items }}>{children}</Dropdown> : null;
}
