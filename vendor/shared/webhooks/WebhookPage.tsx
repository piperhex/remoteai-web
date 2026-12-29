import { useEffect, type CSSProperties } from 'react';
import { Button, Spin, theme } from 'antd';
import { Cloud, Inbox as InboxIcon, Plus, RefreshCw, Webhook } from 'lucide-react';
import { t, useLanguage } from '../localization/browserClient';
import { badgeCount, OPEN_INBOX } from './pending';
import { useChatSurfaceTheme } from '../remote-chat/views/useChatSurfaceTheme';
import { Center, Problem } from './Common';
import { Dialogs } from './Dialogs';
import { Inbox } from './Inbox';
import { Integrations } from './Integrations';
import { PreviewLink } from './MessageBody';
import { type WebhookClient } from './protocol';
import { useWebhookPreview } from './useWebhookPreview';
import { useWebhooks, type Manager } from './useWebhooks';
import styles from './webhooks.module.less';

interface Props {
  client?: WebhookClient;
  preferredHost?: string;
  login?: () => void;
  onOpenThread: (deviceId: string, threadId: string) => void;
  onBack: () => void;
}

interface Shell {
  palette: CSSProperties;
  preferredHost?: string;
  onBack: () => void;
  openThread: Props['onOpenThread'];
}

function Header({ manager }: { manager?: Manager }) {
  const refresh = t('client.webhooks.refresh');
  return <header className={styles.header}>
    <Webhook className={styles.logo} size="1.5em" />
    <h1>{t('client.webhooks.title')}</h1>
    {manager?.snapshot && <span className={styles.connection}>
      <Cloud size="1.25em" />{t('client.webhooks.shared')}
    </span>}
    {manager && <Button className={styles.refresh} aria-label={refresh} title={refresh} loading={manager.loading}
      icon={<RefreshCw size="1.1em" />} onClick={() => void manager.refresh()} />}
  </header>;
}

function Navigation({ manager }: { manager: Manager }) {
  const pending = manager.snapshot?.messages.filter(item => !item.handled).length;
  const create = t('client.webhooks.create');
  return <div className={styles.nav}>
    <div className={styles.tabs}>
      <button type="button" aria-pressed={manager.tab === 'inbox'} onClick={() => manager.changeTab('inbox')}>
        <InboxIcon size="1.15em" />{t('client.webhooks.inbox')}{!!pending && <span>{badgeCount(pending)}</span>}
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

function Connected({ client, ...shell }: Shell & { client: WebhookClient }) {
  const manager = useWebhooks(client, shell.openThread);
  const preview = useWebhookPreview();
  const { dialog, selected, select, changeTab } = manager;
  useEffect(() => {
    if (dialog) return;
    const showInbox = () => changeTab('inbox');
    window.addEventListener(OPEN_INBOX, showInbox);
    return () => window.removeEventListener(OPEN_INBOX, showInbox);
  }, [dialog, changeTab]);
  useEffect(() => {
    if (dialog || preview.visible) return;
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || (event.target as Element)?.closest?.('input')) return;
      if (selected) select(undefined);
      else shell.onBack();
    };
    document.addEventListener('keydown', back);
    return () => document.removeEventListener('keydown', back);
  }, [dialog, preview.visible, selected, select, shell.onBack]);

  return <>
    <Header manager={manager} />
    <PreviewLink.Provider value={preview.open}><Content manager={manager} /></PreviewLink.Provider>
    {preview.window}
    <Dialogs preferredHost={shell.preferredHost} palette={shell.palette} manager={manager} />
  </>;
}

export default function WebhookPage({ client, onOpenThread, preferredHost, onBack, login }: Props) {
  useLanguage();
  const { token } = theme.useToken();
  const surface = useChatSurfaceTheme();
  const palette = {
    ...surface, '--wh-size': token.fontSize + 'px', '--wh-heading': token.fontSizeHeading5 + 'px',
    '--wh-secondary': token.fontSizeSM + 'px', '--wh-muted': token.colorTextSecondary,
    '--wh-warning': token.colorWarningText,
    '--wh-radius': token.borderRadiusLG + 'px',
  } as CSSProperties;
  const shell = { palette, preferredHost, onBack, openThread: onOpenThread };
  return <section className={styles.page} aria-label={t('client.webhooks.title')} style={palette}>
    {client ? <Connected client={client} {...shell} /> : <>
      <Header />
      <Center icon={<Webhook />} title={t('client.webhooks.signIn')}>
        {login && <Button type="primary" onClick={login}>{t('client.webhooks.login')}</Button>}
      </Center>
    </>}
  </section>;
}
