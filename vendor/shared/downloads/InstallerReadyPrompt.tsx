import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Modal } from 'antd';
import { uiText } from '../localization/uiText';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import { isInstallerUrl } from './chatGptInstaller';
import { dismissInstallerPrompt, hasInstallerPrompt, subscribeInstallerPrompts } from './installerPrompts';
import { downloadManager } from './manager';
import type { DownloadOpener } from './openDownload';

function subscribe(listener: () => void) {
  const unsubscribeTasks = downloadManager.subscribe(listener);
  const unsubscribePrompts = subscribeInstallerPrompts(listener);
  return () => { unsubscribeTasks(); unsubscribePrompts(); };
}

interface Props {
  owner: string;
  openInstaller?: { open: DownloadOpener; title: string; description: string; label: string };
}

export function InstallerReadyPrompt({ owner, openInstaller }: Props) {
  useGuiLanguage();
  const task = useSyncExternalStore(subscribe, () => downloadManager.snapshot().find(task =>
    task.source.owner === owner && (task.status === 'ready' || task.status === 'completed')
    && task.website && isInstallerUrl(task.website) && hasInstallerPrompt(task.id)));
  const working = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errorId, setErrorId] = useState('');
  useEffect(() => { void downloadManager.initialize(); }, []);
  if (!task) return null;
  async function confirm() {
    if (!task || working.current) return;
    working.current = true;
    setBusy(true);
    setErrorId('');
    try {
      if (openInstaller) await downloadManager.open(task.id, openInstaller.open);
      else await downloadManager.save(task.id);
      dismissInstallerPrompt(task.id);
    } catch { setErrorId(task.id); }
    finally { working.current = false; setBusy(false); }
  }
  return <Modal open width={400} title={openInstaller?.title ?? uiText('client.projectBrowser.downloadComplete')}
    okText={openInstaller?.label ?? uiText('client.downloads.saveToDevice')} cancelText={uiText('client.app.later')}
    confirmLoading={busy} cancelButtonProps={{ disabled: busy }} closable={!busy} maskClosable={!busy} keyboard={!busy}
    onCancel={() => { if (!working.current) dismissInstallerPrompt(task.id); }} onOk={() => void confirm()}>
    {!openInstaller && <strong>{task.name}</strong>}
    <p>{openInstaller?.description ?? uiText('client.downloads.saveThisFileToYourDeviceToOpenItWith')}</p>
    {errorId === task.id && <p role="alert">{uiText(openInstaller ? 'client.downloads.couldNotOpenTheFileTryAgainOrSaveIt'
      : 'client.downloads.couldNotSaveTheFileCheckAvailableSpaceAndStorage')}</p>}
  </Modal>;
}
