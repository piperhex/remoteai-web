import { BarChart3, Coffee, Download, FolderOpen, Globe, Laptop, Mail, Network, Server, ShieldCheck, Terminal }
  from 'lucide-react';
import { discoveryEntries } from '../../../../shared/navigation/discovery';

export const discoveryIcons = {
  'mind-map': Network,
  files: FolderOpen, lounge: Coffee, mailbox: Mail, browser: Globe, devices: Server, ssh: Terminal, totp: ShieldCheck,
  downloads: Download, 'token-summary': BarChart3,
};
export const desktopDiscoveryIcons = { ...discoveryIcons, devices: Laptop, ssh: Server };

export const webDiscoveryEntries = discoveryEntries.filter(entry => entry.page !== 'port-mappings');
export const desktopDiscoveryEntries = webDiscoveryEntries.filter(entry =>
  entry.page !== 'files' && entry.page !== 'lounge');
export type DesktopDiscoveryTool = typeof desktopDiscoveryEntries[number]['page'];

export const discoveryPreferences = {
  key: 'codex-switch.web.discovery-sidebar-tools',
  defaults: ['browser', 'ssh', 'downloads'] as const,
  accepts: (value: string): value is DesktopDiscoveryTool => desktopDiscoveryEntries.some(entry => entry.page === value),
};
