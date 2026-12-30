import { useState, type CSSProperties } from 'react';
import { Alert, Button, Checkbox, Empty, Input, Modal, Select, Spin, Tag, theme } from 'antd';
import { Fingerprint, Monitor, Search, ShieldCheck } from 'lucide-react';
import { uiText } from '../../localization/uiText';
import { useGuiLanguage } from '../../localization/useGuiLanguage';
import { resultKey, sourceKey, type FingerprintTransport, type Source, type SourceId } from './protocol';
import { ConfirmCheck, failureMessage, ResultCard } from './Results';
import { useFingerprint } from './useFingerprint';
import styles from './Fingerprint.module.less';

interface Props {
  transport: FingerprintTransport;
  ready: boolean;
  host: string;
  mask?: (email: string) => string;
  initial?: SourceId;
  close: () => void;
}

type Manager = ReturnType<typeof useFingerprint>;

function Sources({ manager, items }: { manager: Manager; items: Source[] }) {
  const { token } = theme.useToken();
  const [query, setQuery] = useState('');
  const filter = query.trim().toLowerCase();
  const filtered = items.filter(source => [source.name, ...source.models]
    .some(value => value.toLowerCase().includes(filter)));
  if (!items.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
    description={uiText('client.modelFingerprint.none')} />;
  return <section className={styles.section}>
    <div className={styles.sectionTitle}>
      <strong>{uiText('client.modelFingerprint.sources')}</strong>
      {items.length > 4 && <Input allowClear prefix={<Search size={14} />} value={query}
        aria-label={uiText('client.modelFingerprint.find')} placeholder={uiText('client.modelFingerprint.find')}
        onChange={event => setQuery(event.target.value)} />}
    </div>
    <div className={styles.list} role="group" aria-label={uiText('client.modelFingerprint.sources')}>
      {filtered.map(source => {
        const key = sourceKey(source);
        const checked = manager.selected.has(key);
        return <div key={key} className={styles.row} data-selected={checked}>
          <Checkbox checked={checked} disabled={manager.busy} onChange={e => manager.select(source, e.target.checked)}>
            <strong>{source.name}</strong>
            <span className={styles.muted}>{uiText(source.kind === 'official'
              ? 'client.modelFingerprint.official' : 'client.modelFingerprint.provider')}</span>
          </Checkbox>
          <Select aria-label={uiText('client.modelFingerprint.model', { name: source.name })}
            disabled={manager.busy} value={manager.chosen(source)} onChange={value => manager.choose(source, value)}
            showSearch={source.models.length > 5} options={source.models.map(value => ({ value, label: value }))}
            classNames={{ popup: { root: styles.models } }} virtual={false}
            styles={{ popup: { root: { '--fp-muted': token.colorTextSecondary } as CSSProperties } }} />
        </div>;
      })}
      {!filtered.length && <div className={styles.notice}>{uiText('client.modelFingerprint.noMatches')}</div>}
    </div>
  </section>;
}

function Footer({ manager, ready, close }: { manager: Manager; ready: boolean; close: () => void }) {
  return <div className={styles.footer}>
    <span>{manager.phase === 'cancelling' ? uiText('client.modelFingerprint.cancelling')
      : uiText('client.modelFingerprint.selected', { count: manager.targets.length })}</span>
    {manager.busy ? <Button danger onClick={manager.stop} loading={manager.phase === 'cancelling'}>
      {uiText('client.modelFingerprint.stop')}
    </Button> : <>
      <Button onClick={close}>{uiText('client.modelFingerprint.close')}</Button>
      <ConfirmCheck targets={manager.targets} disabled={!ready} start={manager.start} />
    </>}
  </div>;
}

export function FingerprintDialog({ transport, ready, host, mask, initial, close }: Props) {
  useGuiLanguage();
  const { token } = theme.useToken();
  const manager = useFingerprint(transport, ready, initial);
  const { sources, results, loadError, busy } = manager;
  const items = (sources ?? []).map(source => source.kind === 'official' && mask
    ? { ...source, name: mask(source.name) } : source);
  const labels = new Map(items.map(source => [sourceKey(source), source.name]));
  const variables = {
    '--fp-muted': token.colorTextSecondary, '--fp-line': token.colorBorderSecondary,
    '--fp-fill': token.colorFillTertiary, '--fp-primary': token.colorPrimary,
    '--fp-bg': token.colorPrimaryBg, '--fp-error': token.colorError,
    '--fp-radius': `${token.borderRadiusLG}px`, '--fp-pad': `${token.paddingLG}px`,
  } as CSSProperties;
  return <Modal open centered width={820} onCancel={close} closable={!busy} keyboard={!busy} maskClosable={!busy}
    className={styles.modal} style={variables}
    styles={{ content: { paddingInline: 0 }, header: { paddingInline: token.paddingLG },
      footer: { paddingInline: token.paddingLG } }}
    title={<div className={styles.title}>
      <Fingerprint size={18} />{uiText('client.modelFingerprint.title')}
      <Tag icon={<Monitor size={13} />}>{host}</Tag>
    </div>}
    footer={<Footer manager={manager} ready={ready} close={close} />}>
    <div className={styles.viewport}>
      <div className={styles.intro}>
        {uiText('client.modelFingerprint.intro')}
        <div className={styles.muted}><ShieldCheck size={14} />{uiText('client.modelFingerprint.private')}</div>
      </div>
      {!ready && <div className={styles.notice} role="status">
        <Spin size="small" />{uiText(sources ? 'client.modelFingerprint.disconnected' : 'client.settings.connecting')}
      </div>}
      {ready && loadError && <Alert type="error" showIcon message={failureMessage(loadError)}
        action={<Button size="small" onClick={manager.reload}>{uiText('client.modelFingerprint.reload')}</Button>} />}
      {ready && !loadError && !sources && <div className={styles.notice}><Spin size="small" /></div>}
      {manager.missing && <Alert showIcon type="warning" message={uiText('client.modelFingerprint.unavailable')} />}
      {!!results.length && <section className={styles.section}>
        <strong>{uiText('client.modelFingerprint.results')}</strong>
        <div className={styles.muted}>{uiText('client.modelFingerprint.caution')}</div>
        <div className={styles.comparison}>
          {results.map(result => <ResultCard key={resultKey(result.target)} result={result}
            name={labels.get(sourceKey(result.target)) ?? ''} disabled={busy || !ready} start={manager.start} />)}
        </div>
      </section>}
      {sources && <Sources items={items} manager={manager} />}
    </div>
  </Modal>;
}
