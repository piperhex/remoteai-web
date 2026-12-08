import { useId, useState } from 'react';
import { Button, Form, Input } from 'antd';
import { Settings2 } from 'lucide-react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { displayText } from '../localization/browserClient';
import { browserRetrySettings } from './browserRetrySettings';
import { parseRetryFields } from './retrySettings';

export function DownloadRetrySettings({ mobile = false, text = displayText }) {
  const attemptsId = useId(), intervalId = useId();
  const [open, setOpen] = useState(false);
  const [attempts, setAttempts] = useState('');
  const [seconds, setSeconds] = useState('');
  const [failed, setFailed] = useState(false);
  const value = parseRetryFields(attempts, seconds);
  const title = text('client.downloads.retrySettings.title');
  const edit = () => {
    const saved = browserRetrySettings.read();
    setAttempts(String(saved.maxRetries)); setSeconds(String(saved.intervalSeconds));
    setFailed(false); setOpen(true);
  };
  const save = () => {
    if (!value) return;
    try { browserRetrySettings.save(value); setOpen(false); }
    catch { setFailed(true); }
  };
  return <>
    <button type="button" className={mobile ? 'download-icon-button' : 'dw-button'} aria-label={title}
      aria-haspopup="dialog" onClick={edit}><Settings2 size={mobile ? 20 : 17} />{!mobile && title}</button>
    {open && <AdaptiveSheet open title={title} onClose={() => setOpen(false)} width={380}
      className={mobile ? 'download-retry-sheet' : undefined}>
      <Form layout="vertical" onFinish={save}>
        <Form.Item label={text('client.downloads.retrySettings.attempts')} htmlFor={attemptsId}
          extra={text('client.downloads.retrySettings.hint')}>
          <Input id={attemptsId} inputMode="numeric" value={attempts} onChange={e => setAttempts(e.target.value)} />
        </Form.Item>
        <Form.Item label={text('client.downloads.retrySettings.interval')} htmlFor={intervalId}>
          <Input id={intervalId} inputMode="numeric" value={seconds} onChange={e => setSeconds(e.target.value)} />
        </Form.Item>
        {failed && <p role="alert">{text('client.downloads.retrySettings.saveFailed')}</p>}
        <Button type="primary" htmlType="submit" block disabled={!value}>{text('client.projectBrowser.save')}</Button>
      </Form>
    </AdaptiveSheet>}
  </>;
}
