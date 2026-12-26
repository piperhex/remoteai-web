import { BarChart3, Coffee, Download, EthernetPort, FileSpreadsheet, FolderOpen, GalleryVerticalEnd, Globe,
  Laptop, LayoutGrid, Mail,
  MonitorSmartphone, Network, NotebookPen, Presentation, Projector, Server, ShieldCheck } from 'lucide-react';
import { discoveryEntriesFor } from '../../../../shared/navigation/discovery';
import { SshIcon } from '../../../../shared/terminal/SshIcon';

export const discoveryIcons = {
  ports: EthernetPort,
  boards: Presentation,
  notes: NotebookPen,
  workbooks: LayoutGrid,
  presentations: GalleryVerticalEnd,
  'mind-map': Network,
  files: FolderOpen, lounge: Coffee, mailbox: Mail, browser: Globe, devices: Server, ssh: SshIcon, totp: ShieldCheck,
  downloads: Download, 'token-summary': BarChart3,
};
export const desktopDiscoveryIcons = {
  ...discoveryIcons, workbooks: FileSpreadsheet, presentations: Projector, devices: Laptop,
  'android-display': MonitorSmartphone,
};

export const webDiscoveryEntries = discoveryEntriesFor(discoveryIcons, 'mobile');
export const desktopDiscoveryEntries = discoveryEntriesFor(desktopDiscoveryIcons).filter(entry =>
  entry.page !== 'files' && entry.page !== 'lounge');
export type DesktopDiscoveryTool = typeof desktopDiscoveryEntries[number]['page'];

export const discoveryPreferences = {
  key: 'codex-switch.web.discovery-sidebar-tools',
  defaults: ['browser', 'ssh', 'downloads'] as const,
  accepts: (value: string): value is DesktopDiscoveryTool => desktopDiscoveryEntries.some(entry => entry.page === value),
};
