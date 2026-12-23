import { useLayoutEffect, useRef, useState } from 'react';
import { Empty, Input, type InputRef } from 'antd';
import { Search, X } from 'lucide-react';
import type { MessageKey } from '@remoteai/i18n';
import styles from './SettingsSearch.module.less';

type Translate = (key: MessageKey) => string;

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
}

// Search the localized labels actually rendered by the host, including async and optional settings.
// Keep controls mounted so filtering never discards an unfinished edit.
function filterSettings(root: HTMLElement, selector: string, terms: string[]) {
  const groups = new Set<HTMLElement>();
  let count = 0;
  for (const item of root.querySelectorAll<HTMLElement>(selector)) {
    const group = item.closest<HTMLElement>('.settings-group');
    const title = group?.querySelector('h2')?.textContent ?? group?.getAttribute('aria-label') ?? '';
    const text = normalize(`${title} ${item.textContent}`);
    const match = terms.every(term => text.includes(term));
    item.toggleAttribute('data-settings-hidden', !match);
    if (!match) continue;
    count++;
    if (group) groups.add(group);
  }
  for (const group of root.querySelectorAll<HTMLElement>('.settings-group')) {
    group.toggleAttribute('data-settings-hidden', !groups.has(group));
  }
  return { count, ids: [...groups].map(group => group.id) };
}

export function useSettingsSearch(selector: string, enabled = true) {
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ReturnType<typeof filterSettings>>();
  const normalized = enabled ? normalize(query).trim() : '';

  useLayoutEffect(() => {
    const node = root.current;
    if (!node || !normalized) {
      setResults(undefined);
      return;
    }
    const terms = normalized.split(' ');
    const update = () => {
      const next = filterSettings(node, selector, terms);
      setResults(previous => previous?.count === next.count && previous.ids.join() === next.ids.join()
        ? previous : next);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(node, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      node.querySelectorAll('[data-settings-hidden]').forEach(item => item.removeAttribute('data-settings-hidden'));
    };
  }, [normalized, selector]);

  return { root, query, setQuery, results };
}

export function SettingsSearch({ t, value, onChange }: {
  t: Translate; value: string; onChange: (value: string) => void;
}) {
  const input = useRef<InputRef>(null);
  const label = t('client.configEditor.searchSettingNamesOrKeywords');
  const clear = () => { onChange(''); input.current?.focus(); };
  return <Input ref={input} className={styles.search} role="searchbox" aria-label={label} placeholder={label}
    prefix={<Search aria-hidden size="1.25em" />} value={value} onChange={event => onChange(event.target.value)}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing || !value) return;
      event.stopPropagation();
      clear();
    }}
    suffix={value ? <button type="button" className={styles.clear} aria-label={t('client.mail.clearSearch')}
      onClick={clear}><X size="1.1em" aria-hidden /></button> : <span />} />;
}

export function NoMatchingSettings({ t }: { t: Translate }) {
  return <div role="status" className={styles.empty}>
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('client.configEditor.noMatchingSettings')} />
  </div>;
}
