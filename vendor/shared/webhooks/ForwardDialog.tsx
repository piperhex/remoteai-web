import { Button, Input, Modal, Spin } from 'antd';
import { Check, Search } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { t } from '../localization/browserClient';
import type { MessageKey } from '../localization/messages';
import { Problem } from './Common';
import { failure, type Conversation, type InboxEntry, type WebhookClient } from './protocol';
import type { Manager } from './useWebhooks';
import styles from './webhooks.module.less';

interface PickerProps {
  client: WebhookClient;
  onSelect: (id: string) => void;
  value: string;
  disabled: boolean;
}

function ConversationPicker({ client, onSelect, value, disabled }: PickerProps) {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Conversation[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [more, setMore] = useState<string>();
  const [error, setError] = useState<MessageKey>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(undefined);
    const timer = window.setTimeout(() => {
      void client.conversations(search.trim(), cursor).then(page => {
        if (!current) return;
        setItems(previous => {
          if (!cursor) return page.conversations;
          const ids = new Set(previous.map(item => item.threadId));
          return [...previous, ...page.conversations.filter(item => !ids.has(item.threadId))];
        });
        setMore(page.nextCursor && page.nextCursor !== cursor ? page.nextCursor : undefined);
      }).catch(cause => { if (current) setError(failure(cause)); })
        .finally(() => { if (current) setLoading(false); });
    }, cursor || !search ? 0 : 300);
    return () => { current = false; window.clearTimeout(timer); };
  }, [client, search, cursor]);

  const label = t('client.webhooks.searchThread');
  return <div className={styles.field}>
    <strong>{t('client.webhooks.chooseThread')}</strong>
    <Input prefix={<Search size="1.1em" />} placeholder={label} aria-label={label} allowClear
      value={search} disabled={disabled} maxLength={120} onChange={event => {
        setCursor(undefined); setMore(undefined); setItems([]); onSelect(''); setSearch(event.target.value);
      }} />
    <div className={styles.conversations} aria-busy={loading}>
      {items.map(item => <button key={item.threadId} type="button" aria-pressed={item.threadId === value}
        className={styles.conversation} disabled={disabled} onClick={() => onSelect(item.threadId)}>
        <span>
          <strong>{item.name || t('client.webhooks.untitled')}</strong>
          <small>{item.cwd ? `${item.cwd} · ${item.threadId}` : item.threadId}</small>
        </span>
        {value === item.threadId && <Check size="1.15em" />}
      </button>)}
      {loading && <Spin size="small" />}
      {error && <Problem issue={error} />}
      {!loading && !error && !items.length && <p>{t('client.webhooks.noThreads')}</p>}
      {more && !loading && <Button type="link" disabled={disabled} onClick={() => setCursor(more)}>
        {t('client.webhooks.more')}</Button>}
    </div>
  </div>;
}

export function ForwardDialog({ manager, entry, append, palette }: {
  manager: Manager; entry: InboxEntry; append: boolean; palette: CSSProperties;
}) {
  const [message, setMessage] = useState(entry.message);
  const [threadId, setThread] = useState('');
  const [path, setPath] = useState('');
  const { busy, error, snapshot, client } = manager;
  const valid = !!message.trim() && (!append || !!threadId) && !!snapshot?.connected;
  const send = () => {
    if (valid) void manager.forward({ id: entry.id, message, ...(append ? { threadId } : { cwd: path.trim() }) });
  };
  return <Modal open centered width={540} title={t(append ? 'client.webhooks.append' : 'client.webhooks.createChat')}
    onCancel={() => manager.open()} okText={t('client.webhooks.send')} cancelText={t('client.webhooks.cancel')}
    confirmLoading={busy} okButtonProps={{ disabled: !valid }} onOk={send} closable={!busy} maskClosable={false}
    cancelButtonProps={{ disabled: busy }} keyboard={!busy}>
    <div style={palette} className={styles.dialog}>
      <p className={styles.hint}>{t('client.webhooks.review')}</p>
      {append ? <ConversationPicker client={client} value={threadId} onSelect={setThread} disabled={busy} />
        : <label className={styles.field}>{t('client.webhooks.folder')}
          <Input value={path} maxLength={4096} disabled={busy} placeholder={t('client.webhooks.folderHint')}
            onChange={event => setPath(event.target.value)} />
        </label>}
      <label className={styles.field}>{t('client.webhooks.message')}
        <Input.TextArea rows={6} className={styles.editor} value={message} disabled={busy}
          onChange={event => setMessage(event.target.value)} />
      </label>
      <Problem issue={snapshot?.connected ? error : 'client.webhooks.offline'} />
    </div>
  </Modal>;
}
