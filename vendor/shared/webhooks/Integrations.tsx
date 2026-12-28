import { useState } from 'react';
import { Button } from 'antd';
import { Braces, FolderOpen, KeyRound, Plus, Power, Trash2, Webhook as HookIcon } from 'lucide-react';
import { t } from '../localization/browserClient';
import { AddressField, Back, Center, CopyButton, formatTime } from './Common';
import { operations, requestExample } from './examples';
import type { Webhook } from './protocol';
import type { Manager } from './useWebhooks';
import styles from './webhooks.module.less';

function Example({ address, connected }: { address: string; connected: boolean }) {
  const [index, setIndex] = useState(0);
  const current = operations[index];
  const code = requestExample(address, current.action);
  return <section className={styles.example}>
    <h3><Braces size="1.2em" />{t('client.webhooks.example')}</h3>
    <div className={styles.options}>
      {operations.map(({ action, label }, position) => <Button type={index === position ? 'primary' : 'default'}
        key={action} aria-pressed={index === position} onClick={() => setIndex(position)}>{t(label)}</Button>)}
    </div>
    <p>{t(current.hint)}</p>
    {!connected && current.action !== 'message' && <p className={styles.hint}>{t('client.webhooks.offline')}</p>}
    <div className={styles.script}>
      <div className={styles.scriptHeader}>
        <span>cURL</span>
        <CopyButton label={t('client.webhooks.copyExample')} value={code} />
      </div>
      <pre><code>{code}</code></pre>
    </div>
    <p className={styles.hint}>{t('client.webhooks.keyHint')}</p>
  </section>;
}

function Status({ enabled }: { enabled: boolean }) {
  return <span data-enabled={enabled} className={styles.badge}>
    {t(enabled ? 'client.webhooks.enabled' : 'client.webhooks.disabled')}
  </span>;
}

function Details({ hook, manager }: { hook: Webhook; manager: Manager }) {
  const { enabled, lastUsedAt, id, address } = hook;
  const host = manager.host(hook.deviceId);
  return <article className={styles.detail} aria-label={hook.name}>
    <Back onBack={() => manager.select(undefined)} />
    <div className={styles.titleRow}>
      <h2>{hook.name}</h2>
      <Status enabled={enabled} />
    </div>
    <p className={styles.hint}>{lastUsedAt ? t('client.webhooks.lastUsed', { time: formatTime(lastUsedAt) })
      : t('client.webhooks.unused')}</p>
    <AddressField address={address} />
    <div className={styles.project}>
      <div>
        <strong>{t('client.webhooks.defaultProject')}</strong>
        {hook.defaultCwd ? <code>{hook.defaultCwd}</code> : <span>{t('client.webhooks.noProject')}</span>}
        <span className={styles.meta}>{t('client.webhooks.device')} {host?.name}</span>
      </div>
      <Button icon={<FolderOpen size="1.12em" />} disabled={manager.busy}
        onClick={() => manager.open({ kind: 'project', hook })}>{t('client.webhooks.editProject')}</Button>
    </div>
    <div className={styles.actions}>
      <Button icon={<Power size="1.12em" />} disabled={manager.busy}
        onClick={() => void manager.edit(enabled ? 'disable' : 'enable', id)}>
        {t(enabled ? 'client.webhooks.disable' : 'client.webhooks.enable')}
      </Button>
      <Button icon={<KeyRound size="1.12em" />} disabled={manager.busy}
        onClick={() => manager.open({ kind: 'rotate', hook })}>{t('client.webhooks.rotate')}</Button>
      <Button danger icon={<Trash2 size="1.12em" />} disabled={manager.busy}
        onClick={() => manager.open({ kind: 'delete', hook })}>{t('client.webhooks.delete')}</Button>
    </div>
    {address && <Example address={address} connected={!!host?.connected} />}
  </article>;
}

export function Integrations({ hooks, manager }: { hooks: Webhook[]; manager: Manager }) {
  const hook = hooks.find(item => item.id === manager.selected) ?? hooks[0];
  if (!hook) return <Center icon={<HookIcon />} title={t('client.webhooks.noHooks')}>
    <p>{t('client.webhooks.introBody')}</p>
    <Button type="primary" icon={<Plus size="1.18em" />} onClick={() => manager.open({ kind: 'create' })}>
      {t('client.webhooks.create')}
    </Button>
  </Center>;
  return <div className={styles.split} data-detail={manager.selected === hook.id}>
    <aside className={styles.sidebar}>
      <div className={styles.rows} aria-label={t('client.webhooks.manage')}>
        {hooks.map(item => <button className={styles.row} key={item.id} aria-current={hook.id === item.id}
          onClick={() => manager.select(item.id)} type="button">
          <span className={styles.rowTitle}><HookIcon size="1.1em" /><strong>{item.name}</strong></span>
          <Status enabled={item.enabled} />
        </button>)}
      </div>
    </aside>
    <Details key={hook.id} hook={hook} manager={manager} />
  </div>;
}
