import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Select, theme } from 'antd';
import { t } from '../localization/browserClient';
import type { Computer, Destination } from './protocol';
import styles from './webhooks.module.less';

interface Props {
  computers: Computer[];
  value: Destination;
  onSelect: (value: Destination) => void;
  disabled: boolean;
}

export function TargetPicker({ computers, value, onSelect, disabled }: Props) {
  const id = useId();
  const { token } = theme.useToken();
  const field = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    // Opening with Enter during the modal zoom can leave Select using the scaled width.
    const update = () => setWidth(element.clientWidth || undefined);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const label = t('client.webhooks.target');
  const options = [
    { value: '', label: t('client.webhooks.byRequest') },
    ...computers.map(item => ({ value: item.deviceId, label: item.name, connected: item.connected })),
  ];
  return <div className={styles.field} ref={field}>
    <label htmlFor={id}><strong>{label}</strong></label>
    <Select id={id} aria-label={label} disabled={disabled} options={options} value={value.deviceId ?? ''}
      onChange={deviceId => onSelect({ deviceId: deviceId || null })}
      virtual={false} popupMatchSelectWidth={width} listHeight={214}
      classNames={{ popup: { root: styles.targetPopup } }}
      popupRender={menu => <div style={{ '--wh-muted': token.colorTextSecondary } as CSSProperties}>{menu}</div>}
      optionRender={({ data }) => <div className={styles.targetOption}>
        <span>{data.label}</span>
        {'connected' in data && <>
          <span>{t(data.connected ? 'client.webhooks.online' : 'client.accounts.unavailable')}</span>
          <code>{data.value}</code>
        </>}
      </div>} />
  </div>;
}
