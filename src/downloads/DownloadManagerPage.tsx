import { useState } from 'react';
import { ChevronLeft, Download, Folder, Monitor } from 'lucide-react';
import { displayError, displayText, t, useLanguage } from '../../../../shared/localization/browserClient';
import { DownloadSources } from './DownloadSources';
import { DownloadBrowser } from './DownloadBrowser';
import { DownloadCard } from '../../../../shared/downloads/DownloadCard';
import { useCopyDownloadLink } from '../../../../shared/downloads/copyDownloadLink';
import { useDownloadTasks } from '../../../../shared/downloads/useDownloadTasks';
import { useDownloadSelection } from '../../../../shared/downloads/useDownloadSelection';
import { DownloadBatchActions } from '../../../../shared/downloads/DownloadBatchActions';
import { DownloadRetrySettings } from '../../../../shared/downloads/DownloadRetrySettings';
import { DownloadWorkspace } from '../../../../shared/downloads/desktop/DownloadWorkspace';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import '../../../../shared/downloads/styles.css';
import './DownloadManagerPage.less';
import { downloadManager } from '../../../../shared/downloads/manager';
import { DownloadFileMenu } from './DownloadFileMenu';
import type { OpenMapDownload } from '../../../../shared/mind-map/exportDownloads';

export function DownloadManagerPage({ owner, onBack, fromDiscovery = true, onReference, onOpenMap }: {
  owner: string; onBack: () => void; fromDiscovery?: boolean; onReference?: () => void;
  onOpenMap?: OpenMapDownload;
}) {
  useLanguage();
  const desktop = useDesktopLayout();
  const { copyLink, feedback } = useCopyDownloadLink(displayText, 'mobile');
  const backLabel = t(fromDiscovery ? 'client.discovery.back' : 'client.mobile.back');
  const { connection, tasks, error, busy, run, removeTasks } = useDownloadTasks(owner, { onOpenMap });
  const { selected, toggle, allSelected, toggleAll } = useDownloadSelection(tasks, owner);
  const [view, setView] = useState<'tasks' | 'project' | 'computer'>('tasks');
  if (view !== 'tasks' && connection) return <DownloadBrowser
    key={`${connection.deviceId}:${view}:${connection.threadId ?? connection.cwd ?? ''}`}
    connection={connection} scope={view} back={() => setView('tasks')} />;
  if (desktop) return <DownloadWorkspace tasks={tasks} owner={owner} busy={!!busy} error={error}
    run={run} removeTasks={removeTasks} onBack={onBack} backLabel={backLabel} allowShare sources={<>
      <button type="button" className="dw-button" disabled={!connection?.ready || !(connection.threadId || connection.cwd)}
        onClick={() => setView('project')}><Folder size={17} />{t('client.downloads.currentProject')}</button>
      <button type="button" className="dw-button" disabled={!connection?.ready}
        onClick={() => setView('computer')}><Monitor size={17} />{t('client.downloads.thisComputer')}</button>
    </>} />;
  return <section className="downloads-page mobile-downloads-page">
    {feedback}
    <header className="downloads-header download-manager-navigation"><button type="button" className="download-icon-button"
      aria-label={backLabel} onClick={onBack}>
      <ChevronLeft size={24} /></button><h2>{t('client.downloads.downloads')}</h2><DownloadRetrySettings mobile /></header>
    <div className="download-manager-list">
      <DownloadSources connection={connection} browse={setView} />
      {error && <p role="alert" className="download-notice">{displayError(error)}</p>}
      <div className="download-section-heading"><h3>{t("client.downloads.downloads.ea215a")}</h3>
        <DownloadBatchActions count={selected.size} total={tasks.length} allSelected={allSelected}
          busy={!!busy} toggleAll={toggleAll} remove={() => { void removeTasks([...selected]); }} />
        <small>{t('client.downloads.tasks', { count: tasks.length })}</small>
      </div>
      <div className="download-tasks">{tasks.map(task => <DownloadCard key={task.id} task={task} busy={!!busy}
        selected={selected.has(task.id)} toggleSelection={() => toggle(task.id)} copyLink={copyLink}
        connected={downloadManager.taskConnected(task)}
        action={() => { void run(task); }} open={() => { void run(task, 'open'); }}
        openMenu={<DownloadFileMenu task={task} busy={!!busy || task.status === 'saving'}
          onOpen={() => { void run(task, 'open'); }} onReference={onReference} />}
        share={() => { void run(task, 'share'); }}
        remove={() => { void run(task, 'remove'); }} />)}</div>
      {!tasks.length && <div className="download-empty"><Download size={38} />
        <h3>{t("client.downloads.noDownloadsYet")}</h3>
        <p>{t("client.downloads.browseFilesAboveOrDownloadFromAFilePreviewIn")}</p></div>}
    </div>
  </section>;
}
