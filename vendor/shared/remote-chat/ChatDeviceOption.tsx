import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react';
import { createLucideIcon, Link, Monitor, Smartphone } from 'lucide-react';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { useThreadLongPress } from '../chat/useThreadLongPress';
import { uiText } from '../localization/uiText';
import { isAndroidDevice, type ChatComputer } from './devices';
import type { DeviceLink } from './deviceConnections';
import styles from './ChatDeviceOption.module.less';

// A single slash stays legible at small sizes and matches the native link-variant-off glyph.
const Unlink = createLucideIcon('DeviceUnlink', [
  ['path', { d: 'M12 5.5 14 3.5a5 5 0 0 1 7 7l-2 2M5 11.5l-2 2a5 5 0 0 0 7 7l2-2', key: 'links' }],
  ['path', { d: 'M3 3l18 18', key: 'slash' }],
]);

function ConnectionIcon({ device, connected, title }: { device: ChatComputer; connected: boolean; title: string }) {
  const Icon = isAndroidDevice(device) ? Smartphone : Monitor;
  const Badge = connected ? Link : Unlink;
  return <i className={styles.icon} data-online={device.online}
    aria-hidden="true" title={title}>
    <Icon size={24} strokeWidth={1.8} />
    <Badge className={styles.badge} size={8} strokeWidth={3} />
  </i>;
}

type Props = ComponentPropsWithoutRef<'button'> & { device: ChatComputer; link?: DeviceLink };

export function ChatDeviceOption({ children, device, link, ...props }: Props) {
  const status = link && uiText(link.connected ? 'client.mobile.connected' : 'client.mobile.notConnected');
  const description = [props['aria-description'], status].filter(Boolean).join(' · ');
  const button = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  // Removing the context menu replaces its trigger. Keep keyboard navigation on the same device.
  useLayoutEffect(() => {
    if (!restoreFocus.current || link?.connected) return;
    restoreFocus.current = false;
    button.current?.focus();
  }, [link?.connected]);
  // A touch hold on an unlinked row must not turn into a click that starts a connection.
  const inactive = link && !link.connected && !props.disabled;
  const ignoreHold = useThreadLongPress(() => {}, { enabled: !!inactive });
  const row = <button type="button" {...props} ref={button} className={`${props.className ?? ''} ${styles.row}`}
    {...(inactive ? ignoreHold : {})}
    aria-description={description || undefined}
    data-device-link={link?.connected}>
    {link && status && <ConnectionIcon device={device} connected={link.connected} title={status} />}
    {children}
  </button>;
  if (!link?.connected || props.disabled) return row;
  return <ThreadContextMenu overlayClassName={styles.disconnect} menu={{
    items: [{ key: 'disconnect', icon: <Unlink size={16} />, label: uiText('client.wifiDebug.disconnect') }],
    onClick: () => { restoreFocus.current = true; link.disconnect(); },
  }}>{row}</ThreadContextMenu>;
}
