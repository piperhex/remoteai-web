import { BarChart3, Coffee, Download, EthernetPort, FileSpreadsheet, FolderOpen, Globe, Laptop, Mail,
  Network, NotebookPen, Presentation, Projector, ShieldCheck, Tablet, Webhook } from 'lucide-react';
import { AndroidMenuIcon } from '../../../../shared/navigation/AndroidMenuIcon';
import { discoveryEntriesFor } from '../../../../shared/navigation/discovery';
import { SshIcon } from '../../../../shared/terminal/SshIcon';
import { mobileDiscoveryIcons } from './mobileIcons';
import { canInitiateTablet } from '../../../../shared/navigation/tabletInitiator';

const desktopDiscoveryIcons = {
  boards: Presentation, files: FolderOpen, lounge: Coffee, mailbox: Mail, browser: Globe, ssh: SshIcon, totp: ShieldCheck,
  downloads: Download, 'token-summary': BarChart3,
  notes: NotebookPen, workbooks: FileSpreadsheet, presentations: Projector, 'mind-map': Network,
  'tablet-display': Tablet, 'android-display': AndroidMenuIcon, ports: EthernetPort, devices: Laptop, webhooks: Webhook,
};

export const webDiscoveryEntries = discoveryEntriesFor(mobileDiscoveryIcons, 'mobile')
  .map(entry => ({ ...entry, Icon: mobileDiscoveryIcons[entry.page] }));
export const desktopDiscoveryEntries = discoveryEntriesFor(desktopDiscoveryIcons)
  .filter(entry => entry.page !== 'files' && entry.page !== 'lounge')
  .filter(entry => entry.page !== 'tablet-display' || canInitiateTablet)
  .map(entry => ({ ...entry, Icon: desktopDiscoveryIcons[entry.page] }));
export type DesktopDiscoveryTool = typeof desktopDiscoveryEntries[number]['page'];

export const discoveryPreferences = {
  key: 'codex-switch.web.discovery-sidebar-tools',
  defaults: ['browser', 'ssh', 'downloads'] as const,
  accepts: (value: string): value is DesktopDiscoveryTool => desktopDiscoveryEntries.some(entry => entry.page === value),
};
