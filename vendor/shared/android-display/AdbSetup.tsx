import { useState } from 'react';
import { Button } from 'antd';
import { Download, MonitorSmartphone } from 'lucide-react';
import { ExternalWebsiteLink, openExternalWebsite } from '../browser/ExternalWebsiteLink';
import { t } from '../localization/browserClient';
import { label, problem } from './model';
import { installingAdb, type AdbInstall, type HostState } from './protocol';
import type { Port } from './windows/types';
import styles from './workspace.module.less';

interface SetupProps {
  port: Port;
  status: AdbInstall;
  computer: string;
  compact: boolean;
  refresh: () => void;
}

function installationError(status: AdbInstall) {
  switch (status) {
    case 'downloadFailed': return 'adbDownloadFailed';
    case 'verificationFailed': return 'adbVerificationFailed';
    case 'installFailed': return 'adbInstallFailed';
  }
}

export function AdbSetup({ port, status, computer, compact, refresh }: SetupProps) {
  const [request, setRequest] = useState<'sending' | HostState>();
  const [issue, setIssue] = useState<ReturnType<typeof problem>>();
  const active = request === 'sending' || request === port.snapshot().host || installingAdb(status);
  const progress = status === 'installing' ? 'adbInstalling' : 'adbDownloading';
  const action = label(active ? progress : 'installAdb');
  const failure = issue ?? installationError(status);
  const install = async () => {
    if (active) return;
    setRequest('sending');
    setIssue(undefined);
    try {
      await port.client.call({ action: 'installAdb' });
      // Keep the button disabled between acknowledgment and the first refreshed host snapshot.
      setRequest(port.snapshot().host);
    } catch (error) {
      setRequest(undefined);
      setIssue(problem(error, 'disconnected'));
    }
    port.refresh();
  };

  return <div className={styles.setup} data-compact={compact}>
    <div className={styles.empty}>
      {!compact && <div className={styles.illustration}><MonitorSmartphone aria-hidden="true" /></div>}
      <strong>{label('adbRequired')}</strong>
      <p>{label('adbInstallHint', { computer })}</p>
      {!active && failure && <p className={styles.setupError} role="alert">{label(failure)}</p>}
      <div className={styles.setupActions} aria-live="polite">
        <Button type="primary" icon={<Download size="1.1em" aria-hidden="true" />} onClick={install}
          loading={active} disabled={active} aria-busy={active} aria-label={action}>
          {action}
        </Button>
        {!active && <Button onClick={() => { setIssue(undefined); refresh(); }}>{t('client.chat.refresh')}</Button>}
      </div>
      <ExternalWebsiteLink className={styles.setupTerms} href="https://developer.android.com/studio/terms"
        onOpen={openExternalWebsite}>{label('adbLicense')}</ExternalWebsiteLink>
    </div>
  </div>;
}
