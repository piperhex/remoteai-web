import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Button, Dropdown, theme, type MenuProps } from 'antd';
import { resources as desktopText } from '@remoteai/i18n/desktop';
import { ChevronDown, Download } from 'lucide-react';
import { enqueueChatGptInstaller } from '../browser/downloads/websiteDownloads';
import { windowsInstaller, type InstallerArch } from '../downloads/chatGptInstaller';
import { uiText } from '../localization/uiText';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import styles from './ChatGptMenu.module.less';

interface Props {
  className?: string;
  owner?: string;
  buildArch?: string;
  actions?: MenuProps['items'];
  tools?: MenuProps['items'];
  notify: (message: string) => void;
}

const MENU_CLEARANCE = 12;

function useMenuSpace(open: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const rect = button.current?.getBoundingClientRect();
      if (rect) setMaxHeight(Math.max(rect.top, window.innerHeight - rect.bottom) - MENU_CLEARANCE);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  return { button, maxHeight };
}

export function ChatGptMenu({ className, owner, buildArch, actions = [], tools = [], notify }: Props) {
  const { token } = theme.useToken();
  const label = desktopText[useGuiLanguage()]['actions.chatGpt'];
  const [open, setOpen] = useState(false);
  const { button, maxHeight } = useMenuSpace(open);
  const [arch, setArch] = useState<Awaited<ReturnType<typeof windowsInstaller>>>(null);
  useEffect(() => {
    let active = true;
    void windowsInstaller(navigator, buildArch).then(value => { if (active) setArch(value); });
    return () => { active = false; };
  }, [buildArch]);

  const download = async (target: InstallerArch) => {
    if (!owner) return;
    try {
      await enqueueChatGptInstaller(owner, target);
      notify(uiText('client.downloads.browser.added'));
    } catch {
      notify(uiText('client.downloads.browser.failed'));
    }
  };
  const items = [...actions];
  if (arch && owner) {
    const item = { key: 'download', icon: <Download size={15} />,
      label: uiText('client.downloads.downloadChatGpt') };
    items.push(arch === 'choose' ? { ...item, children: [
      { key: 'x64', label: 'x64', onClick: () => void download('x64') },
      { key: 'arm64', label: 'ARM64', onClick: () => void download('arm64') },
    ] } : { ...item, onClick: () => void download(arch) });
  }
  if (items.length && tools.length) items.push({ type: 'divider' });
  items.push(...tools);
  if (!items.length) return null;

  return <Dropdown trigger={['click']} open={open} onOpenChange={setOpen} placement="bottomRight" autoFocus
    overlayStyle={{ '--tools-muted': token.colorTextSecondary } as CSSProperties}
    menu={{ items, 'aria-label': label, className: styles.menu, style: { maxHeight } }}>
    <Button ref={button} className={className} aria-haspopup="menu" aria-expanded={open}
      icon={<span className={styles.logo} aria-hidden="true" />}>
      {label}<ChevronDown size={14} aria-hidden="true" className={open ? styles.expanded : undefined} />
    </Button>
  </Dropdown>;
}
