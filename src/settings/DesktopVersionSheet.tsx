import { displayError, t } from '../../../../shared/localization/browserClient';
import { useMemo, useState } from 'react';
import { Button } from 'antd-mobile';
import { getActiveSession, getSessionEpoch } from '../api';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { useDesktopUpdate } from '../../../../shared/desktop-update/useDesktopUpdate';
import type { UpdateConnectionOptions } from '../../../../shared/desktop-update/connection';
import '../../../../shared/app-update/desktop-version.css';
import './desktopVersionSheet.less';

type DesktopUpdate = ReturnType<typeof useDesktopUpdate>;

function ComputerPicker({ update, desktop }: { update: DesktopUpdate; desktop: boolean }) {
  const label = t('client.settings.chooseAComputer');
  const { devices, selectedId, select } = update;
  if (!devices.length) return <>
    <strong>{label}</strong>
    <p>{t(update.connected ? 'client.settings.noComputersYetSignInToTheDesktopAppWith'
      : 'client.settings.connecting')}</p>
  </>;
  if (desktop) return <>
    <label htmlFor="desktop-version-device">{label}</label>
    <select id="desktop-version-device" value={selectedId} onChange={event => select(event.target.value)}>
      {devices.map(device => <option key={device.deviceId} value={device.deviceId}>
        {device.name} · {device.platform} · {t(device.online ? 'client.chat.online' : 'client.chat.offline')}
      </option>)}
    </select>
  </>;
  return <div className="desktop-version-devices" role="radiogroup" aria-label={label}>
    <strong>{label}</strong>
    {devices.map(device => <label key={device.deviceId}>
      <strong><input type="radio" name="desktop-version-device" value={device.deviceId}
        checked={selectedId === device.deviceId} onChange={() => select(device.deviceId)} />{device.name}</strong>
      <span>{device.platform} · {t(device.online ? 'client.chat.online' : 'client.chat.offline')}</span>
    </label>)}
  </div>;
}

export function DesktopVersionSheet({ onClose, connectionOptions }: {
  onClose: () => void; connectionOptions?: UpdateConnectionOptions;
}) {
  const epoch = getSessionEpoch();
  const options = useMemo(() => connectionOptions ?? { authorize: async () => {
    const session = getActiveSession();
    if (!session || epoch !== getSessionEpoch()) throw new Error('请重新登录。');
    return session;
  } }, [connectionOptions, epoch]);
  const update = useDesktopUpdate(options);
  const desktop = useDesktopLayout();
  const [confirmation, setConfirmation] = useState<{ deviceId: string; version: string } | null>(null);
  const status = update.status;
  const canConfirm = update.canInstall && confirmation?.deviceId === update.selectedId
    && confirmation.version === status?.latestVersion;
  const install = () => {
    if (!canConfirm || !confirmation) return;
    update.install(confirmation.version);
    setConfirmation(null);
  };
  const title = t(confirmation ? 'client.settings.installDesktopUpdate' : 'client.settings.desktopVersion');
  const content = confirmation ? <>
    <strong>{update.device?.name} · v{confirmation.version}</strong>
    <p>{t('client.settings.theDesktopAppWillRestartActiveConnectionsAndTasksMay')}</p>
  </> : <>
    <ComputerPicker update={update} desktop={desktop} />
    {!update.connected && !!update.devices.length && <p>{t('client.settings.connecting')}</p>}
    {update.device && <>
      <dl><dt>{t('client.settings.version')}</dt>
        <dd>{status?.currentVersion || update.device.appVersion || t('client.settings.versionUnavailable')}</dd>
        {status?.latestVersion && <><dt>{t('client.settings.availableVersion')}</dt><dd>v{status.latestVersion}</dd></>}
      </dl>
      {(!status || !update.connected || !update.device.online) && update.device.appVersion
        && <p>{t('client.settings.versionFromTheLastConnection')}</p>}
      <p role="status">{displayError(update.message)}</p>
      {status?.phase === 'downloading' && status.progress !== null
        && <progress aria-label={t('client.downloads.downloadProgress')} max={100} value={status.progress} />}
      {status?.notes && <div className="desktop-version-notes">{status.notes}</div>}
    </>}
  </>;
  const actions = <div className="desktop-version-actions">
    {confirmation ? <>
      <Button onClick={() => setConfirmation(null)}>{t('client.settings.notNow')}</Button>
      <Button color="primary" disabled={!canConfirm} onClick={install}>{t('client.settings.installAndRestart')}</Button>
    </> : <>
      <Button disabled={!update.canCheck} onClick={update.check}>{t('client.settings.checkForUpdates')}</Button>
      <Button color="primary" disabled={!update.canInstall} onClick={() => {
        if (status?.latestVersion) setConfirmation({ deviceId: update.selectedId, version: status.latestVersion });
      }}>{t('client.settings.installUpdate')}</Button>
    </>}
  </div>;
  const error = update.error && <p role="alert" className="desktop-version-error">{displayError(update.error)}</p>;
  return <AdaptiveSheet open title={title} onClose={onClose} width={400} className="desktop-version-sheet"
    presentation={desktop ? 'adaptive' : 'bottom'}>
    {desktop ? <div className="desktop-version">{content}{actions}{error}</div> : <>
      <div className="desktop-version-scroll">
        <div className="desktop-version">{content}{error}</div>
      </div>
      {actions}
    </>}
  </AdaptiveSheet>;
}
