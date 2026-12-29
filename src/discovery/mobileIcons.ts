import { createLucideIcon, Webhook } from 'lucide-react';
import { SshIcon } from '../../../../shared/terminal/SshIcon';

// Match the native outline glyphs on Lucide's 24-unit grid without loading another icon font.
function outline(name: string, d: string) {
  return createLucideIcon(name, [['path', { d, key: 'outline' }]]);
}

export const mobileDiscoveryIcons = {
  webhooks: Webhook,
  lounge: outline('Cafe', 'M4.5 4.5H17v9a4 4 0 0 1-4 4H9a4.5 4.5 0 0 1-4.5-4.5Z'
    + ' M17 4.5h2a2.25 2.25 0 0 1 0 4.5h-2 M3 20h16'),
  downloads: outline('TrayDownload', 'M12 2.25V16m-4-4 4 4 4-4 M7.5 8.25H6a2 2 0 0 0-2 2v9.5a2 2 0 0 0 2 2h12'
    + 'a2 2 0 0 0 2-2v-9.5a2 2 0 0 0-2-2h-1.5'),
  totp: outline('ShieldCheck', 'M12 2.25Q8 4 2.25 5.25Q2.5 17.5 12 21.75Q21.5 17.5 21.75 5.25Q16 4 12 2.25Z'
    + ' M8.5 12l2.5 2.5 4.5-6'),
  mailbox: outline('Envelope', 'M4.5 5.25h15a2.25 2.25 0 0 1 2.25 2.25v9a2.25 2.25 0 0 1-2.25 2.25h-15'
    + 'a2.25 2.25 0 0 1-2.25-2.25v-9A2.25 2.25 0 0 1 4.5 5.25Z M5 7.5l7 5 7-5'),
  notes: outline('Note', 'M4.5 4.5A2.25 2.25 0 0 1 6.75 2.25h6l6.75 6.8V19.5a2.25 2.25 0 0 1-2.25 2.25H6.75'
    + 'A2.25 2.25 0 0 1 4.5 19.5Z M12.75 2.25v5.3q0 1.5 1.5 1.5h5.25 M9 13.5h6 M9 17.25h6'),
  workbooks: createLucideIcon('Grid', [
    ['rect', { x: '2.25', y: '2.25', width: '8.25', height: '8.25', rx: '1.5', key: 'topLeft' }],
    ['rect', { x: '13.5', y: '2.25', width: '8.25', height: '8.25', rx: '1.5', key: 'topRight' }],
    ['rect', { x: '2.25', y: '13.5', width: '8.25', height: '8.25', rx: '1.5', key: 'bottomLeft' }],
    ['rect', { x: '13.5', y: '13.5', width: '8.25', height: '8.25', rx: '1.5', key: 'bottomRight' }],
  ]),
  'mind-map': outline('MindMap', 'M6 7a2.25 2.25 0 1 1 0-4.5A2.25 2.25 0 1 1 6 7'
    + ' M18 7a2.25 2.25 0 1 1 0-4.5A2.25 2.25 0 1 1 18 7 M6 7c0 7 12 7 12 0 M12 12.25V17'
    + ' M12 17a2.25 2.25 0 1 1 0 4.5A2.25 2.25 0 1 1 12 17'),
  boards: createLucideIcon('Easel', [
    ['rect', { x: '2.25', y: '3.75', width: '19.5', height: '12.75', rx: '2', key: 'canvas' }],
    ['path', { d: 'M12 2.25v1.5 M7 16.5 5.25 22 M17 16.5 18.75 22 M12 16.5v3', key: 'legs' }],
  ]),
  'port-mappings': outline('PortMapping', 'M4.5 7.5h15 M14.25 2.25l5.25 5.25-5.25 5.25'
    + ' M19.5 16.5h-15 M9.75 11.25 4.5 16.5l5.25 5.25'),
  ports: createLucideIcon('Chip', [
    ['rect', { x: '3.75', y: '3.75', width: '16.5', height: '16.5', rx: '2.75', key: 'case' }],
    ['rect', { x: '6.75', y: '6.75', width: '10.5', height: '10.5', rx: '1', key: 'core' }],
    ['path', { d: 'M8 2v1.75M12 2v1.75M16 2v1.75 M8 22v-1.75M12 22v-1.75M16 22v-1.75'
      + ' M2 8h1.75M2 12h1.75M2 16h1.75 M22 8h-1.75M22 12h-1.75M22 16h-1.75', key: 'pins' }],
  ]),
  devices: outline('DeviceStorage', 'M3 6a9 3.75 0 1 1 18 0 9 3.75 0 1 1-18 0v12a9 3.75 0 0 0 18 0V6'
    + ' M3 10a9 3.75 0 0 0 18 0 M3 14a9 3.75 0 0 0 18 0'),
  files: outline('OpenFolder', 'M3 9V6a2 2 0 0 1 2-2h4l2 1.75h8a2 2 0 0 1 2 2V9'
    + ' M3.5 9h17q2.25 0 2 2l-.8 8q-.2 1.5-2 1.5H4.3q-1.8 0-2-1.5l-.8-8q-.25-2 2-2Z'),
  presentations: outline('Slides', 'M5.25 8.25h13.5A2.25 2.25 0 0 1 21 10.5V19a2.25 2.25 0 0 1-2.25 2.25H5.25'
    + 'A2.25 2.25 0 0 1 3 19v-8.5a2.25 2.25 0 0 1 2.25-2.25 M5 5.25h14 M7 2.75h10'),
  'token-summary': outline('Usage', 'M1.5 1.5v21h21 M4.5 9h3v10.5h-3Z M11.25 6h3v13.5h-3Z M18 3h3v16.5h-3Z'),
  ssh: SshIcon,
};
