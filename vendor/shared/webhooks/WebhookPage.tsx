import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Button, Spin, theme } from 'antd';
import { ChevronDown, ChevronLeft, Inbox as InboxIcon, Monitor, Plus, RefreshCw, Webhook } from 'lucide-react';
import { t, useLanguage } from '../localization/browserClient';
import { ChatDevices } from '../remote-chat/views/ChatDevices';
import type { ChatComputer } from '../remote-chat/devices';
import type { ComputerListRefresh } from '../remote-chat/ComputerSearchBar';
import { useChatSurfaceTheme } from '../remote-chat/views/useChatSurfaceTheme';
import { Center, Problem } from './Common';
import { Dialogs } from './Dialogs';
import { Inbox } from './Inbox';
import { Integrations } from './Integrations';
import { type WebhookClient } from './protocol';
import { useWebhooks, type Manager } from './useWebhooks';
import styles from './webhooks.module.less';

interface Props {
  devices: ChatComputer[];
  localId?: string;
  initialDeviceId?: string;
  clientFor?: (id: string) => WebhookClient;
  login?: () => void;
  deviceRefresh?: ComputerListRefresh;
  onOpenThread: (deviceId: string, threadId: string) => void;
  onBack: () => void;
}

interface Shell {
  device: string;
  palette: CSSProperties;
  choose: () => void;
  onBack: () => void;
  openThread: (threadId: string) => void;
}

function Header({ device, choose, onBack, manager }: Shell & { manager?: Manager }) {
  const refresh = t('client.webhooks.refresh');
  return <header className={styles.header}>
    <Button type="text" aria-label={t('client.discovery.back')} icon={<ChevronLeft size="1.4em" />} onClick={onBack} />
    <Webhook className={styles.logo} size="1.5em" />
    <h1>{t('client.webhooks.title')}</h1>
    {manager?.snapshot?.connected && <span className={styles.connection}>
      {t('client.webhooks.online')}
    </span>}
    <Button className={styles.device} aria-label={t('client.settings.chooseAComputer')} title={device}
      onClick={choose} disabled={manager?.busy} icon={<Monitor size="1.14em" />}>
      <span>{device}</span><ChevronDown size="1em" />
    </Button>
    {manager && <Button aria-label={refresh} title={refresh} loading={manager.loading}
      icon={<RefreshCw size="1.1em" />} onClick={() => void manager.refresh()} />}
  </header>;
}

function Navigation({ manager }: { manager: Manager }) {
  const pending = manager.snapshot?.messages.filter(item => !item.handled).length;
  const create = t('client.webhooks.create');
  return <div className={styles.nav}>
    <div className={styles.tabs}>
      <button type="button" aria-pressed={manager.tab === 'inbox'} onClick={() => manager.changeTab('inbox')}>
        <InboxIcon size="1.15em" />{t('client.webhooks.inbox')}{!!pending && <span>{pending}</span>}
      </button>
      <button type="button" aria-pressed={manager.tab === 'hooks'} onClick={() => manager.changeTab('hooks')}>
        <Webhook size="1.15em" />{t('client.webhooks.manage')}
      </button>
    </div>
    <Button type="primary" aria-label={create} title={create} icon={<Plus size="1.2em" />} disabled={manager.busy}
      onClick={() => manager.open({ kind: 'create' })}><span className={styles.createLabel}>{create}</span></Button>
  </div>;
}

function Content({ manager }: { manager: Manager }) {
  const { snapshot, problem, loading, tab } = manager;
  if (!snapshot) return <div className={styles.loading} role="status">
    {loading && <Spin />}<Problem issue={problem} />
  </div>;
  if (!snapshot.hooks.length && !snapshot.messages.length) return <Center icon={<Webhook />}
    title={t('client.webhooks.intro')}>
    <p>{t('client.webhooks.introBody')}</p>
    <Button type="primary" icon={<Plus size="1.2em" />} onClick={() => manager.open({ kind: 'create' })}>
      {t('client.webhooks.create')}
    </Button>
  </Center>;
  return <>
    <Navigation manager={manager} />
    {!manager.dialog && <Problem issue={manager.error ?? problem} />}
    {tab === 'inbox' ? <Inbox messages={snapshot.messages} manager={manager} />
      : <Integrations hooks={snapshot.hooks} manager={manager} />}
  </>;
}

function Connected({ client, choosing, ...shell }: Shell & { client: WebhookClient; choosing: boolean }) {
  const manager = useWebhooks(client, shell.openThread);
  const { dialog, selected, select } = manager;
  useEffect(() => {
    if (dialog || choosing) return;
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || (event.target as Element)?.closest?.('input')) return;
      if (selected) select(undefined);
      else shell.onBack();
    };
    document.addEventListener('keydown', back);
    return () => document.removeEventListener('keydown', back);
  }, [dialog, choosing, selected, select, shell.onBack]);

  return <>
    <Header {...shell} manager={manager} />
    <Content manager={manager} />
    <Dialogs device={shell.device} palette={shell.palette} manager={manager} />
  </>;
}

function DevicePrompt({ shell, login, children }: { shell: Shell; login?: () => void; children?: ReactNode }) {
  return <>
    <Header {...shell} choose={login ?? shell.choose} />
    <Center icon={<Monitor />} title={t(login ? 'client.webhooks.signIn' : 'client.webhooks.choose')}>
      {children ?? <Button type="primary" onClick={login ?? shell.choose}>
        {t(login ? 'client.webhooks.login' : 'client.settings.chooseAComputer')}
      </Button>}
    </Center>
  </>;
}

export default function WebhookPage(props: Props) {
  useLanguage();
  const [choosing, setChoosing] = useState(false);
  const [selection, setSelection] = useState(props.initialDeviceId);
  const { token } = theme.useToken();
  const surface = useChatSurfaceTheme();
  const { devices, localId, clientFor, onBack, deviceRefresh } = props;
  const id = selection ?? props.initialDeviceId ?? (devices.length === 1 ? devices[0].deviceId : undefined);
  const device = devices.find(item => item.deviceId === id);
  const target = device?.deviceId;
  const client = useMemo(() => target && clientFor?.(target), [target, clientFor]);
  const palette = {
    ...surface, '--wh-size': token.fontSize + 'px', '--wh-heading': token.fontSizeHeading5 + 'px',
    '--wh-secondary': token.fontSizeSM + 'px', '--wh-muted': token.colorTextSecondary,
    '--wh-warning': token.colorWarningText,
    '--wh-radius': token.borderRadiusLG + 'px',
  } as CSSProperties;
  const shell = { palette, device: device?.name || t('client.settings.chooseAComputer'),
    openThread: (threadId: string) => { if (target) props.onOpenThread(target, threadId); },
    choose: () => setChoosing(true), onBack };
  return <section className={styles.page} aria-label={t('client.webhooks.title')} style={palette}>
    {client && target ? <Connected key={target} client={client} choosing={choosing} {...shell} />
      : <DevicePrompt shell={shell} login={clientFor ? undefined : props.login}>
        {deviceRefresh?.loading && !devices.length ? <Spin /> : undefined}
      </DevicePrompt>}
    {choosing && <ChatDevices allowOffline devices={devices} refresh={deviceRefresh} localDeviceId={localId}
      choose={next => { setSelection(next); setChoosing(false); }} onClose={() => setChoosing(false)} />}
  </section>;
}
