import { Button, Tooltip } from 'antd';
import { Smartphone } from 'lucide-react';
import { t } from '../localization/browserClient';
import { oriented } from './model';
import type { DisplayConfig } from './protocol';
import styles from './workspace.module.less';

interface Props {
  config: DisplayConfig;
  onChange: (config: DisplayConfig) => void;
  disabled?: boolean;
}

export function OrientationButton({ config, onChange, disabled }: Props) {
  const toLandscape = config.width <= config.height;
  const title = t(toLandscape ? 'client.mobile.switchToLandscape' : 'client.mobile.switchToPortrait');
  return <Tooltip title={title} mouseEnterDelay={0.45} placement="bottom">
    <Button className={styles.orientation} aria-label={title} disabled={disabled}
      icon={<Smartphone size="1.28em" strokeWidth={1.8} className={toLandscape ? styles.horizontal : undefined} />}
      onClick={() => onChange(oriented(config, toLandscape))}>
      <span className={styles.orientationTitle}>{title}</span>
    </Button>
  </Tooltip>;
}
