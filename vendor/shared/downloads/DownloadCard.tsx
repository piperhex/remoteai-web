import type { ReactNode } from 'react';
import { Download, ExternalLink, FileImage, FileText, Link2, Network, Pause, Play, Share2, Trash2 } from 'lucide-react';
import { displayText, displayError } from '../localization/browserClient';
import type { DownloadTask } from './types';
import { archivePercent, archiveStatus } from '../remote-chat/archiveDownload';
import { canPreviewCompletedDownload } from './previewCompletedDownload';
import { canShareDownload } from './shareDownload';
import { canCopyDownloadLink } from './copyDownloadLink';
import { downloadCompletionDetails } from './completion';
import { isMapDownload } from '../mind-map/exportDownloads';
import { exportTitleKey } from './exportSource';

export function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

/** A restored browser task may already carry the same guidance as its disconnected state. */
export function downloadConnectionHint(task: DownloadTask) {
  const key = task.browser || task.website ? 'client.downloads.browser.unavailable'
    : task.source.attachment ? 'client.lounge.fileUnavailable'
    : 'client.downloads.reconnectToTheOriginalComputerToResume';
  return task.message === key ? undefined : key;
}

const STATUS = { queued: "client.downloads.queued", preparing: "client.downloads.preparingAndCheckingTheFile", downloading: "client.downloads.downloading.e2fc57", verifying: "client.downloads.verifying",
  ready: "client.downloads.readyToSave", saving: "client.downloads.saving", paused: "client.downloads.paused", completed: "client.chat.completed", failed: "client.downloads.downloadFailed" };

export function DownloadCard({ task, busy, connected, action, open, share, remove,
  selected = false, toggleSelection, text = displayText, openMenu, copyLink }: {
  task: DownloadTask; busy: boolean; connected: boolean; action: () => void; remove: () => void;
  open: () => void; share?: () => void; text?: typeof displayText;
  selected?: boolean; toggleSelection?: () => void;
  openMenu?: ReactNode;
  copyLink?: (task: DownloadTask) => void;
}) {
  const running = ['downloading', 'queued', 'preparing', 'verifying'].includes(task.status);
  const completed = ['completed', 'ready', 'saving'].includes(task.status);
  const hint = !connected && !completed && downloadConnectionHint(task);
  const titleKey = completed && exportTitleKey(task.source);
  const completion = completed ? downloadCompletionDetails(task, text) : undefined;
  const label = task.browser?.awaitingConfirmation ? 'client.downloads.keep'
    : completed ? "client.downloads.saveToDevice" : running ? "client.downloads.pause" : "client.downloads.resumeDownload";
  const Icon = completed ? Download : running ? Pause : Play;
  const selection = toggleSelection && <input type="checkbox" className="download-selection" checked={selected}
    disabled={busy} aria-label={text('client.downloads.selectTask', { name: task.name })} onChange={toggleSelection} />;
  const openButton = completed && !task.sync && (openMenu ?? <button type="button" className="download-button"
    onClick={open} disabled={busy || task.status === 'saving'}>
    <ExternalLink size={17} />{text('client.portForwarding.open')}</button>);
  const deleteButton = <button type="button" className="download-button download-danger" disabled={busy}
    onClick={remove}><Trash2 size={17} />{text('client.projectBrowser.deleted')}</button>;
  const link = copyLink && canCopyDownloadLink(task);
  const compact = link || !!titleKey
    || (completed && !!openMenu && !task.sync && canPreviewCompletedDownload(task, 'direct'));
  const card = compact ? 'download-card download-export' : 'download-card';
  return <article className={`${card}${toggleSelection ? ' is-selectable' : ''}${selected ? ' is-selected' : ''}`}
    aria-label={task.name} onClick={event => {
      if (!busy && !(event.target as HTMLElement).closest('button, input')) toggleSelection?.();
    }}>
    {compact ? <ExportDetails task={task} selection={selection} text={text} completed={completed}
      copy={link && <button type="button" className="download-button download-copy-link" disabled={busy}
        onClick={() => copyLink(task)}><Link2 size={16} />{text('client.mobile.copyLink')}</button>}
      title={titleKey ? text(titleKey) : task.source.deviceName} />
      : <TransferDetails task={task} selection={selection} text={text} completed={completed} />}
    {completion?.summary && <p className="download-completion">{completion.summary}</p>}
    {task.message && task.status !== 'completed' && <p role="status" className="download-notice">
      {displayError(task.message)}</p>}
    {hint && <p className="download-notice">{text(hint)}</p>}
    <div className="download-actions">
      {compact ? deleteButton : openButton}
      {completed && !task.sync && !task.browser && share && canShareDownload(task) &&
        <button type="button" className="download-button" onClick={share} disabled={busy || task.status === 'saving'}>
          <Share2 size={17} />{text("client.downloads.share")}</button>}
      {!(completed && (task.sync || task.browser)) && <button type="button"
        className={compact && !completed ? 'download-button download-transfer' : 'download-button'} onClick={action}
        disabled={busy || task.status === 'saving' || (!running && !completed && !connected)}>
        <Icon size={17} />{text(label)}</button>}
      {compact ? openButton : deleteButton}
    </div>
  </article>;
}

interface DetailsProps {
  task: DownloadTask; selection: ReactNode; text: typeof displayText;
}

function TransferDetails({ task, selection, text, completed }: DetailsProps & { completed: boolean }) {
  const preparation = task.status === 'preparing' ? task.preparation : undefined;
  const downloadPercent = task.size ? Math.round(task.received / task.size * 100) : 0;
  const percent = preparation ? archivePercent(preparation) : completed ? 100 : downloadPercent;
  const status = task.browser?.awaitingConfirmation ? 'client.downloads.browser.insecure'
    : task.sync && task.status === 'verifying' ? 'client.conversationSync.importing'
    : task.sync && task.status === 'completed' ? 'client.conversationSync.imported'
    : preparation ? archiveStatus(preparation) : STATUS[task.status];
  return <>
    <div className="download-task-heading">
      {selection}
      <strong>{task.name}</strong><span>{text(status)}
      {preparation?.phase === 'compressing' && ` · ${percent}%`}</span></div>
    <p className="download-path">{task.source.deviceName} · {task.source.path}</p>
    <TransferProgress task={task} text={text} percent={percent} status={status} />
  </>;
}

function TransferProgress({ task, text, percent, status }: Omit<DetailsProps, 'selection'> & {
  percent?: number; status: string;
}) {
  const preparation = task.status === 'preparing' ? task.preparation : undefined;
  const detail = preparation ? text("client.downloads.compressedFiles", {
    done: preparation.completedFiles, total: preparation.totalFiles,
  }) : `${formatBytes(task.received)} / ${formatBytes(task.size)}`;
  return <>
    <progress max={100} value={percent} aria-label={text(
      preparation ? "client.downloads.compressionProgress" : "client.downloads.downloadProgress.38d673", { name: task.name })} />
    <div className="download-task-meta"><span>
      {task.status === 'preparing' && preparation?.phase !== 'compressing' ? text(status) : detail}</span>
      {task.status === 'downloading' && !!task.bytesPerSecond && <span>{formatBytes(task.bytesPerSecond)}/s</span>}
    </div>
  </>;
}

function cardStatus(task: DownloadTask) {
  if (task.browser?.awaitingConfirmation) return 'client.downloads.browser.insecure';
  if (task.status === 'downloading') return 'client.mobile.downloading';
  if (task.status === 'failed') return 'client.mobile.downloadInterrupted';
  return STATUS[task.status];
}

function ExportDetails({ task, selection, text, title, copy, completed }: DetailsProps & {
  title: string; copy: ReactNode; completed: boolean;
}) {
  const Icon = isMapDownload(task) ? Network : task.mimeType === 'image/png' ? FileImage : FileText;
  const percent = task.size ? Math.min(100, Math.floor(task.received / task.size * 100)) : 0;
  const status = cardStatus(task);
  return <>
    <div className="download-export-heading">
      <span className="download-export-icon"><Icon size={23} /></span>
      <div><strong>{task.name}</strong><span>{title}</span></div>
      {selection}
    </div>
    <div className="download-export-status" data-status={task.status}><span>{text(status)}</span>
      {completed ? formatBytes(task.size) : `${percent}%`}{copy}</div>
    {!completed && <TransferProgress task={task} text={text} percent={percent} status={status} />}
  </>;
}
