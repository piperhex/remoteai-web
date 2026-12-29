import { useState } from 'react';
import { InputNumber, Modal, Radio, Switch, Typography } from 'antd';
import { Keyboard } from 'lucide-react';
import { AppIcon } from './Applications';
import { label, needsRestart } from './model';
import { OrientationButton } from './OrientationButton';
import type { DisplayConfig } from './protocol';
import { DIMENSION, MAX_PIXELS } from './resolution';
import type { Target } from './useWorkspace';
import styles from './workspace.module.less';

export function AppInfo({ target, close }: { target: Target; close: () => void }) {
  const { app, session } = target;
  return <Modal open centered width={400} title={label('appInfo')} footer={null} onCancel={close}>
    <div className={styles.identity}><AppIcon app={app} /><strong>{app.name}</strong></div>
    <dl className={styles.details}>
      <dt>{label('package')}</dt><dd>{app.package}</dd>
      <dt>{label('version')}</dt><dd>{app.version || '—'}</dd>
      <dt>{label('device')}</dt><dd>{target.serial}</dd>
      {session?.connected && <><dt>{label('running')}</dt><dd>{label('displayId', { id: session.displayId })}</dd></>}
    </dl>
    {session && !session.connected && <div role="status">{label('disconnected')}</div>}
  </Modal>;
}

interface SettingsProps {
  target: Target;
  initial: DisplayConfig;
  close: () => void;
  apply: (config: DisplayConfig) => void;
}

const fields = {
  width: { ...DIMENSION, title: 'width' },
  height: { ...DIMENSION, title: 'height' },
  dpi: { min: 96, max: 640, step: 10, title: 'density' },
  fps: { min: 1, max: 120, step: 5, title: 'fps' },
  bitrate: { min: 0.25, max: 40, step: 0.5, title: 'bitrate' },
} as const;

function InputPreference({ enabled, supported, change }: {
  enabled: boolean; supported: boolean; change: (enabled: boolean) => void;
}) {
  return <div className={styles.inputPreference}>
    <label>
      <Keyboard size="1.25em" aria-hidden="true" />
      <span>{label('computerInput')}</span>
      <Switch checked={enabled} disabled={!supported} onChange={change} aria-label={label('computerInput')} />
    </label>
    <Typography.Text type="secondary">
      {label(supported ? 'computerInputHint' : 'computerInputRequires')}
    </Typography.Text>
  </div>;
}

export function DisplaySettings({ target, initial, close, apply }: SettingsProps) {
  const [config, setConfig] = useState(initial);
  const interrupted = target.session?.connected === false;
  const restart = interrupted || !!target.session && needsRestart(target.session.config, config);
  const inputChanged = !!target.session?.config.computerInput !== !!config.computerInput;
  const restartHint = inputChanged ? 'inputRestartHint' : 'restartHint';
  const valid = config.width * config.height <= MAX_PIXELS;
  const keys = Object.keys(fields) as Array<keyof typeof fields>;
  return <Modal open centered title={label('settings')} width={424} onCancel={close}
    okText={label(restart ? 'applyRestart' : 'apply')} cancelText={label('cancel')}
    okButtonProps={{ disabled: !valid }} onOk={() => apply(config)}>
    <div className={styles.displayIdentity}>
      <div className={styles.identity}><AppIcon app={target.app} /><strong>{target.app.name}</strong></div>
      <OrientationButton config={config} onChange={setConfig} />
    </div>
    <div className={styles.settings}>
      <InputPreference enabled={!!config.computerInput} supported={!!target.app.supportsComputerInput}
        change={computerInput => setConfig({ ...config, computerInput })} />
      <Radio.Group value={config.fit} onChange={event => setConfig({ ...config, fit: event.target.value === true })}
        aria-label={label('resolution')}>
        <Radio value={true}>{label('auto')}</Radio><Radio value={false}>{label('manual')}</Radio>
      </Radio.Group>
      {keys.map(key => {
        const { min, max, step, title } = fields[key];
        const scale = key === 'bitrate' ? 1_000_000 : 1;
        return <label key={key}>{label(title)}
          <InputNumber disabled={config.fit && (key === 'width' || key === 'height')}
            min={min} max={max} step={step} precision={scale === 1 ? 0 : 2} aria-label={label(title)}
            value={config[key] / scale} onChange={value => {
              if (value !== null) setConfig({ ...config, [key]: Math.round(value * scale) });
            }} />
        </label>;
      })}
      {!valid && <p role="alert">{label('invalid')}</p>}
      {restart && <p role="status">{label(interrupted ? 'disconnected' : restartHint)}</p>}
    </div>
  </Modal>;
}
